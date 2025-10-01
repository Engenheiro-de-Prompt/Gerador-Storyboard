import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Slide, Storyboard, Settings } from '../types';

type ApiKeys = { gemini?: string; openai?: string };

/**
 * A wrapper for the native fetch API that adds a timeout and logging.
 * This is crucial to prevent the app from hanging on slow network requests.
 * @param resource The URL to fetch.
 * @param options The fetch options.
 * @param timeout The timeout in milliseconds.
 */
async function fetchWithTimeout(resource: RequestInfo | URL, options: RequestInit = {}, timeout = 60000) {
    console.log(`[FETCH_TIMEOUT] Starting fetch for: ${resource}. Timeout set to ${timeout}ms.`);
    const controller = new AbortController();
    const id = setTimeout(() => {
        console.warn(`[FETCH_TIMEOUT] Aborting fetch for ${resource} due to timeout.`);
        controller.abort();
    }, timeout);

    try {
        const response = await fetch(resource, {
            ...options,
            signal: controller.signal  
        });
        console.log(`[FETCH_TIMEOUT] Fetch successful for: ${resource}. Clearing timeout.`);
        clearTimeout(id);
        return response;
    } catch (error) {
        console.error(`[FETCH_TIMEOUT] Fetch failed for: ${resource}. Clearing timeout.`, error);
        clearTimeout(id);
        if (error instanceof DOMException && error.name === 'AbortError') {
            throw new Error(`A requisição para '${resource}' demorou mais de ${timeout / 1000} segundos e foi cancelada.`);
        }
        throw error;
    }
}


const slideSchema = {
    type: Type.OBJECT,
    properties: {
        imagePrompt: { type: Type.STRING },
        narration: { type: Type.STRING },
        lettering: { type: Type.STRING },
        technicalDescription: { type: Type.STRING },
    },
    required: ["imagePrompt", "narration", "lettering", "technicalDescription"]
};

const storyboardSchema = {
    type: Type.OBJECT,
    properties: {
        reasoning: {
            type: Type.STRING,
            description: "Seu raciocínio passo a passo sobre como você dividiu o roteiro e criou o conteúdo para cada slide."
        },
        slides: {
            type: Type.ARRAY,
            items: slideSchema
        }
    },
    required: ["reasoning", "slides"]
};

/**
 * Creates a valid WAV file Blob from raw PCM audio data.
 * @param pcmData The raw audio data.
 * @param sampleRate The sample rate of the audio (e.g., 24000).
 * @returns A Blob representing the WAV file.
 */
const createWavFileFromPcm = (pcmData: ArrayBuffer, sampleRate: number): Blob => {
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = pcmData.byteLength;
    const fileSize = 36 + dataSize;

    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);

    // RIFF header
    view.setUint8(0, 'R'.charCodeAt(0));
    view.setUint8(1, 'I'.charCodeAt(0));
    view.setUint8(2, 'F'.charCodeAt(0));
    view.setUint8(3, 'F'.charCodeAt(0));
    view.setUint32(4, fileSize, true);
    view.setUint8(8, 'W'.charCodeAt(0));
    view.setUint8(9, 'A'.charCodeAt(0));
    view.setUint8(10, 'V'.charCodeAt(0));
    view.setUint8(11, 'E'.charCodeAt(0));

    // fmt chunk
    view.setUint8(12, 'f'.charCodeAt(0));
    view.setUint8(13, 'm'.charCodeAt(0));
    view.setUint8(14, 't'.charCodeAt(0));
    view.setUint8(15, ' '.charCodeAt(0));
    view.setUint32(16, 16, true); // Sub-chunk size (16 for PCM)
    view.setUint16(20, 1, true); // Audio format (1 for PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);

    // data chunk
    view.setUint8(36, 'd'.charCodeAt(0));
    view.setUint8(37, 'a'.charCodeAt(0));
    view.setUint8(38, 't'.charCodeAt(0));
    view.setUint8(39, 'a'.charCodeAt(0));
    view.setUint32(40, dataSize, true);

    return new Blob([view.buffer, pcmData], { type: 'audio/wav' });
};


export const aiService = {
    generateStoryboardStructure: async (script: string, settings: Settings, apiKeys: ApiKeys): Promise<Storyboard> => {
        console.log(`[AI_SERVICE] Generating storyboard structure with model: ${settings.textModel}...`);

        try {
            let parsed: any;
            if (settings.textModel.startsWith('gemini')) {
                if (!apiKeys.gemini) throw new Error("Chave de API da Gemini não fornecida.");
                const ai = new GoogleGenAI({ apiKey: apiKeys.gemini });
                const prompt = settings.scriptPrompt
                    .replace('{Variavel_dinamica_roteiro}', script)
                    .replace('{Variavel_dinamica_numero_de_slides}', String(settings.numSlides))
                    .replace('{Variavel_dinamica_prompt_imagem}', settings.imageGenPrompt);
                
                const response = await ai.models.generateContent({
                    model: settings.textModel,
                    contents: prompt,
                    config: {
                        responseMimeType: 'application/json',
                        responseSchema: storyboardSchema,
                    },
                });
                const text = response.text.trim();
                parsed = JSON.parse(text);
            } else { // Assume OpenAI model
                if (!apiKeys.openai) throw new Error("Chave de API da OpenAI não fornecida.");
                const systemPrompt = settings.scriptPrompt
                    .replace('O roteiro é:\n---\n{Variavel_dinamica_roteiro}\n---', '')
                    .replace('{Variavel_dinamica_numero_de_slides}', String(settings.numSlides))
                    .replace('{Variavel_dinamica_prompt_imagem}', settings.imageGenPrompt);

                const openAITool = {
                    type: "function",
                    function: {
                        name: "create_storyboard",
                        description: "Cria a estrutura de um storyboard com base em um roteiro.",
                        parameters: {
                            type: "object",
                            properties: {
                                reasoning: { type: "string", description: "Seu raciocínio passo a passo sobre como você dividiu o roteiro e criou o conteúdo para cada slide." },
                                slides: { type: "array", items: {
                                        type: "object",
                                        properties: {
                                            imagePrompt: { type: "string" },
                                            narration: { type: "string" },
                                            lettering: { type: "string" },
                                            technicalDescription: { type: "string" },
                                        },
                                        required: ["imagePrompt", "narration", "lettering", "technicalDescription"]
                                }}
                            },
                            required: ["reasoning", "slides"]
                        }
                    }
                };
                
                const response = await fetchWithTimeout('/openai/v1/chat/completions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKeys.openai}` },
                    body: JSON.stringify({
                        model: settings.textModel,
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: `Aqui está o roteiro para o storyboard: \n\n${script}` }
                        ],
                        tools: [openAITool],
                        tool_choice: {"type": "function", "function": {"name": "create_storyboard"}}
                    }),
                }, 90000);

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(`Falha na API da OpenAI: ${errorData.error.message}`);
                }
                const result = await response.json();
                const functionArguments = result.choices[0].message.tool_calls[0].function.arguments;
                parsed = JSON.parse(functionArguments);
            }

            const storyboardWithIds: Storyboard = {
                ...parsed,
                slides: parsed.slides.map((slide: Omit<Slide, 'id'>) => ({
                    ...slide,
                    id: crypto.randomUUID(),
                })),
            };

            if (storyboardWithIds.slides.length === 0) {
                 throw new Error("A IA não retornou slides. Tente refinar seu roteiro ou prompt.");
            }
            console.log("[AI_SERVICE] Storyboard structure generated successfully.");
            return storyboardWithIds;
        } catch (error) {
            console.error("[AI_SERVICE] Error generating storyboard structure:", error);
            throw new Error(`Falha ao gerar o storyboard. Verifique o console para mais detalhes. Error: ${(error as Error).message}`);
        }
    },

    generateImage: async (prompt: string, model: string, apiKeys: ApiKeys): Promise<string> => {
        console.log(`[AI_SERVICE] generateImage called. Model: ${model}.`);
        if (model.startsWith('imagen')) {
            if (!apiKeys.gemini) throw new Error("Chave de API da Gemini não fornecida.");
            const ai = new GoogleGenAI({ apiKey: apiKeys.gemini });
            const response = await ai.models.generateImages({
                model: model,
                prompt: prompt,
                config: { numberOfImages: 1, outputMimeType: 'image/jpeg', aspectRatio: '16:9' },
            });
            return response.generatedImages[0].image.imageBytes;
        } else { // Assume DALL-E
            if (!apiKeys.openai) throw new Error("Chave de API da OpenAI não fornecida.");
            console.log('[AI_SERVICE] Calling OpenAI DALL-E API via proxy.');
            
            const response = await fetchWithTimeout('/openai/v1/images/generations', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeys.openai}`,
                },
                body: JSON.stringify({
                    model: model,
                    prompt: prompt,
                    n: 1,
                    size: '1792x1024',
                    response_format: 'b64_json',
                    quality: 'standard',
                }),
            }, 90000); // 90-second timeout

            console.log(`[AI_SERVICE] OpenAI image API response status: ${response.status}`);
            if (!response.ok) {
                const errorData = await response.json();
                console.error("[AI_SERVICE] OpenAI Image Gen Error:", errorData);
                throw new Error(`Falha na geração de imagem da OpenAI: ${errorData.error.message}`);
            }

            const result = await response.json();
            console.log('[AI_SERVICE] Successfully parsed OpenAI image API response.');
            return result.data[0].b64_json;
        }
    },

    editImage: async (base64ImageData: string, mimeType: string, prompt: string, apiKeys: ApiKeys): Promise<string> => {
        if (!apiKeys.gemini) throw new Error("Chave de API da Gemini não fornecida para a edição de imagem.");
        const ai = new GoogleGenAI({ apiKey: apiKeys.gemini });
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image-preview',
            contents: {
                parts: [
                    { inlineData: { data: base64ImageData, mimeType: mimeType } },
                    { text: prompt },
                ],
            },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                return part.inlineData.data;
            }
        }
        throw new Error("A edição de imagem não retornou uma nova imagem.");
    },

    generateAudio: async (text: string, voice: string, model: string, apiKeys: ApiKeys): Promise<{ audioB64: string, mimeType: string }> => {
        console.log(`[AI_SERVICE] generateAudio called. Model: ${model}, Voice: ${voice}.`);

        if (model.startsWith('gemini-2.5-flash-preview-tts')) {
            console.log(`[AI_SERVICE] Attempting generation with Gemini Native TTS. Voice: ${voice}`);
            if (!apiKeys.gemini) throw new Error("Chave de API da Gemini não fornecida para Gemini TTS.");
            try {
                const ai = new GoogleGenAI({ apiKey: apiKeys.gemini });
                const response = await ai.models.generateContent({
                    model: model,
                    contents: text,
                    config: {
                        responseModalities: ["AUDIO"],
                        speechConfig: {
                            voiceConfig: {
                                prebuiltVoiceConfig: {
                                    voiceName: voice,
                                }
                            }
                        },
                    }
                });
                
                const part = response.candidates?.[0]?.content?.parts?.[0];
                if (part?.inlineData?.data) {
                    const mimeType = part.inlineData.mimeType;
                    console.log(`[AI_SERVICE] Successfully generated audio with Gemini Native TTS. Raw MimeType: ${mimeType}`);

                    if (mimeType.startsWith('audio/L16')) {
                        console.log('[AI_SERVICE] Raw PCM audio detected. Converting to WAV format.');
                        const binaryString = atob(part.inlineData.data);
                        const len = binaryString.length;
                        const bytes = new Uint8Array(len);
                        for (let i = 0; i < len; i++) {
                            bytes[i] = binaryString.charCodeAt(i);
                        }

                        const rateMatch = mimeType.match(/rate=(\d+)/);
                        const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;

                        const wavBlob = createWavFileFromPcm(bytes.buffer, sampleRate);
                        
                        return new Promise((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                                const base64Audio = (reader.result as string).split(',')[1];
                                console.log('[AI_SERVICE] Successfully converted PCM to WAV and encoded to base64.');
                                resolve({ audioB64: base64Audio, mimeType: 'audio/wav' });
                            };
                            reader.onerror = (error) => {
                                console.error('[AI_SERVICE] Error converting WAV blob to base64.', error);
                                reject(error);
                            };
                            reader.readAsDataURL(wavBlob);
                        });
                    }
                    
                    // If it's already a playable format (like audio/wav), return it directly.
                    return { audioB64: part.inlineData.data, mimeType: mimeType };
                } else {
                    console.error("Invalid Gemini TTS response structure:", response);
                    throw new Error("A resposta da API Gemini TTS não continha dados de áudio válidos.");
                }
            } catch (error) {
                console.error(`[AI_SERVICE] Gemini Native TTS failed:`, error);
                throw new Error(`Falha na geração de áudio com Gemini TTS: ${(error as Error).message}`);
            }
        }

        const tryGoogleTTS = async (inputText: string, googleVoice: string): Promise<{ audioB64: string, mimeType: string }> => {
            console.log(`[AI_SERVICE] Attempting generation with Google TTS. Voice: ${googleVoice}`);
            if (!apiKeys.gemini) throw new Error("Chave de API da Gemini (Google Cloud) não fornecida.");
            
            const GOOGLE_TTS_ENDPOINT = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKeys.gemini}`;
            const response = await fetchWithTimeout(GOOGLE_TTS_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    input: { text: inputText },
                    voice: { languageCode: 'pt-BR', name: googleVoice },
                    audioConfig: { audioEncoding: 'MP3' }
                }),
            }, 90000);

            if (!response.ok) {
                const errorData = await response.json();
                console.error("[AI_SERVICE] Google TTS Gen Error:", JSON.stringify(errorData, null, 2));
                throw new Error(errorData.error?.message || 'Unknown Google TTS API error');
            }

            const result = await response.json();
            console.log('[AI_SERVICE] Successfully generated audio with Google TTS.');
            return { audioB64: result.audioContent, mimeType: 'audio/mpeg' };
        };

        const tryOpenAITTS = async (inputText: string, openAIVoice: string, openAIModel: string): Promise<{ audioB64: string, mimeType: string }> => {
            console.log(`[AI_SERVICE] Attempting generation with OpenAI TTS. Model: ${openAIModel}, Voice: ${openAIVoice}`);
            if (!apiKeys.openai) throw new Error("Chave de API da OpenAI não fornecida.");
            
            const response = await fetchWithTimeout('/openai/v1/audio/speech', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKeys.openai}`,
                },
                body: JSON.stringify({
                    model: openAIModel,
                    input: inputText,
                    voice: openAIVoice,
                }),
            }, 90000);

            if (!response.ok) {
                const errorData = await response.json();
                console.error(`[AI_SERVICE] OpenAI Audio Gen Error:`, errorData);
                throw new Error(`Falha na geração de áudio da OpenAI: ${errorData.error.message}`);
            }
            
            const blob = await response.blob();
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                   const base64Audio = (reader.result as string).split(',')[1];
                   console.log('[AI_SERVICE] Successfully generated audio with OpenAI TTS.');
                   resolve({ audioB64: base64Audio, mimeType: 'audio/mpeg' });
                };
                reader.onerror = (error) => {
                     console.error('[AI_SERVICE] Error converting audio blob to base64.', error);
                     reject(error);
                };
                reader.readAsDataURL(blob);
            });
        };

        const isGoogleCloudTTSPreferred = model.startsWith('google-tts');
        
        if (isGoogleCloudTTSPreferred) {
            try {
                return await tryGoogleTTS(text, voice);
            } catch (googleError) {
                console.warn(`[AI_SERVICE] Google TTS failed: ${(googleError as Error).message}. Falling back to OpenAI TTS.`);
                try {
                    return await tryOpenAITTS(text, 'alloy', 'gpt-4o-mini-tts');
                } catch (openaiError) {
                    console.error(`[AI_SERVICE] OpenAI TTS fallback also failed: ${(openaiError as Error).message}.`);
                    throw new Error("Falha na geração de áudio com Google e OpenAI. Verifique as configurações e a conexão.");
                }
            }
        } else { // OpenAI is preferred
            try {
                return await tryOpenAITTS(text, voice, model);
            } catch (openaiError) {
                console.warn(`[AI_SERVICE] OpenAI TTS failed: ${(openaiError as Error).message}. Falling back to Google TTS.`);
                try {
                    return await tryGoogleTTS(text, 'pt-BR-Wavenet-A');
                } catch (googleError) {
                     console.error(`[AI_SERVICE] Google TTS fallback also failed: ${(googleError as Error).message}.`);
                    throw new Error("Falha na geração de áudio com OpenAI e Google. Verifique as configurações e a conexão.");
                }
            }
        }
    }
};
