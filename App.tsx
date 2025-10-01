import React, { useState } from 'react';
import useLocalStorage from './hooks/useLocalStorage';
import { Settings, Storyboard, Slide } from './types';
import { DEFAULT_SETTINGS } from './constants';
import { aiService } from './services/aiService';
import InitialScreen from './components/InitialScreen';
import StoryboardEditor from './components/StoryboardEditor';
import Loader from './components/Loader';
import GoogleSlidesIntegration from './components/GoogleSlidesIntegration';


// This is a global declaration for the JSZip library loaded from CDN.
declare var JSZip: any;

// --- INÍCIO DO SERVIÇO DE GERAÇÃO DE VÍDEO ---

// Tipos de movimento da câmera para o efeito Ken Burns
type PanDirection = 'left' | 'right' | 'up' | 'down';
type ZoomDirection = 'in' | 'out';
type CameraMovement = { type: 'pan'; direction: PanDirection } | { type: 'zoom'; direction: ZoomDirection };

// Sequência de movimentos a serem aplicados aos slides
const MOVEMENTS: CameraMovement[] = [
    { type: 'zoom', direction: 'in' },
    { type: 'pan', direction: 'right' },
    { type: 'zoom', direction: 'out' },
    { type: 'pan', direction: 'left' },
    { type: 'pan', direction: 'up' },
    { type: 'pan', direction: 'down' },
];


/**
 * Carrega uma imagem de uma fonte base64.
 * @param src A string base64 da imagem.
 * @returns Uma promessa que resolve para um elemento HTMLImageElement.
 */
const loadImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(err);
        img.src = src;
    });
};

/**
 * Draws karaoke-style subtitles on a canvas, with word wrapping. It reveals words
 * from the text based on the progress parameter.
 * @param ctx The 2D rendering context of the canvas.
 * @param text The full text to be potentially displayed.
 * @param progress The progress of the audio playback (0.0 to 1.0).
 * @param canvasWidth The width of the canvas.
 * @param canvasHeight The height of the canvas.
 */
const drawKaraokeSubtitles = (ctx: CanvasRenderingContext2D, text: string, progress: number, canvasWidth: number, canvasHeight: number) => {
    const allWords = text.split(/\s+/).filter(w => w.length > 0);
    if (allWords.length === 0) return;

    // Determine which words to show based on progress
    const wordsToShowCount = Math.ceil(progress * allWords.length);
    const textToShow = allWords.slice(0, wordsToShowCount).join(' ');

    const fontSize = Math.max(24, canvasHeight * 0.04);
    ctx.font = `bold ${fontSize}px 'Montserrat', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.shadowColor = 'black';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    // Word wrapping logic
    const maxWidth = canvasWidth * 0.9;
    const words = textToShow.split(' ');
    let lines: string[] = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
        const testLine = currentLine.length === 0 ? words[i] : currentLine + ' ' + words[i];
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && i > 0) {
            lines.push(currentLine);
            currentLine = words[i];
        } else {
            currentLine = testLine;
        }
    }
    lines.push(currentLine);

    // To prevent the screen from filling up, only show the last few lines.
    const MAX_LINES = 3;
    if (lines.length > MAX_LINES) {
        lines = lines.slice(lines.length - MAX_LINES);
    }

    // Drawing logic
    const lineHeight = fontSize * 1.2;
    const startY = canvasHeight - (canvasHeight * 0.1) - ((lines.length - 1) * lineHeight);

    lines.forEach((line, index) => {
        ctx.fillText(line, canvasWidth / 2, startY + (index * lineHeight));
    });

    // Reset shadow properties
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
};


/**
 * Cria um vídeo do storyboard combinando imagens e áudio.
 * @param slides Array de slides do storyboard.
 * @param withSubtitles Se deve incluir legendas (narração em estilo karaokê).
 * @returns Uma promessa que resolve para um Blob de vídeo.
 */
const createStoryboardVideo = async (slides: Slide[], withSubtitles: boolean): Promise<Blob> => {
    const VIDEO_WIDTH = 1280;
    const VIDEO_HEIGHT = 720;
    const FRAME_RATE = 30;

    const canvas = document.createElement('canvas');
    canvas.width = VIDEO_WIDTH;
    canvas.height = VIDEO_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível obter o contexto do canvas.');

    const audioContext = new AudioContext();
    const audioBuffers: AudioBuffer[] = [];
    let totalDuration = 0;

    for (const slide of slides) {
        if (slide.generatedAudio) {
            const audioData = atob(slide.generatedAudio.split(',')[1]);
            const audioBytes = new Uint8Array(audioData.length);
            for (let i = 0; i < audioData.length; i++) audioBytes[i] = audioData.charCodeAt(i);
            try {
                const buffer = await audioContext.decodeAudioData(audioBytes.buffer);
                audioBuffers.push(buffer);
                totalDuration += buffer.duration;
            } catch (e) {
                console.warn("Falha ao decodificar áudio para o slide, usando silêncio.", e);
                const silentDuration = 5;
                const silentBuffer = audioContext.createBuffer(1, audioContext.sampleRate * silentDuration, audioContext.sampleRate);
                audioBuffers.push(silentBuffer);
                totalDuration += silentDuration;
            }
        } else {
            const silentDuration = 5;
            const silentBuffer = audioContext.createBuffer(1, audioContext.sampleRate * silentDuration, audioContext.sampleRate);
            audioBuffers.push(silentBuffer);
            totalDuration += silentDuration;
        }
    }

    if (totalDuration === 0) throw new Error("Não há conteúdo de áudio para gerar o vídeo.");

    const mergedBuffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * totalDuration), audioContext.sampleRate);
    const channelData = mergedBuffer.getChannelData(0);
    let offset = 0;
    for (const buffer of audioBuffers) {
        channelData.set(buffer.getChannelData(0), offset);
        offset += buffer.length;
    }

    const audioDestination = audioContext.createMediaStreamDestination();
    const audioSource = audioContext.createBufferSource();
    audioSource.buffer = mergedBuffer;
    audioSource.connect(audioDestination);

    const canvasStream = canvas.captureStream(FRAME_RATE);
    const audioStream = audioDestination.stream;
    const combinedStream = new MediaStream([...canvasStream.getTracks(), ...audioStream.getTracks()]);

    const mimeType = 'video/mp4';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
        console.warn(`${mimeType} não é suportado. O arquivo pode ser gerado como .webm.`);
    }

    const recorder = new MediaRecorder(combinedStream, { mimeType });
    const recordedChunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordedChunks.push(event.data);
    };

    const recordingPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(recordedChunks, { type: mimeType }));
    });

    recorder.start();
    audioSource.start(0);

    const slideDurations: { start: number, end: number }[] = [];
    let currentTime = 0;
    audioBuffers.forEach(buffer => {
        slideDurations.push({ start: currentTime, end: currentTime + buffer.duration });
        currentTime += buffer.duration;
    });

    const images = await Promise.all(
        slides.map(slide => loadImage(slide.generatedImage || slide.uploadedImage || ''))
    );
    
    const slideMovements = slides.map((_, index) => MOVEMENTS[index % MOVEMENTS.length]);

    const drawFrame = () => {
        if (recorder.state !== 'recording' || audioContext.state === 'closed') return;

        const elapsedTime = audioContext.currentTime;
        if (elapsedTime >= totalDuration) {
            recorder.stop();
            audioContext.close().catch(e => console.warn("Erro ao fechar AudioContext:", e));
            return;
        }

        const currentSlideIndex = slideDurations.findIndex(d => elapsedTime >= d.start && elapsedTime < d.end);
        if (currentSlideIndex !== -1) {
            ctx.fillStyle = 'black';
            ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
            
            const img = images[currentSlideIndex];
            if (img && img.complete && img.naturalHeight !== 0) {
                 // Lógica do Efeito Ken Burns (movimento de câmera)
                const movement = slideMovements[currentSlideIndex];
                const slideDuration = slideDurations[currentSlideIndex].end - slideDurations[currentSlideIndex].start;
                const timeInSlide = elapsedTime - slideDurations[currentSlideIndex].start;
                const progress = slideDuration > 0 ? Math.min(timeInSlide / slideDuration, 1.0) : 1.0;

                const ZOOM_FACTOR = 1.15;
                const videoAspect = VIDEO_WIDTH / VIDEO_HEIGHT;
                const imageAspect = img.width / img.height;

                let cropWidth, cropHeight, cropX, cropY;
                if (imageAspect > videoAspect) { // Imagem mais larga, corta as laterais
                    cropHeight = img.height;
                    cropWidth = cropHeight * videoAspect;
                    cropX = (img.width - cropWidth) / 2;
                    cropY = 0;
                } else { // Imagem mais alta, corta topo/base
                    cropWidth = img.width;
                    cropHeight = cropWidth / videoAspect;
                    cropX = 0;
                    cropY = (img.height - cropHeight) / 2;
                }
                const baseRect = { x: cropX, y: cropY, width: cropWidth, height: cropHeight };

                let startRect = { ...baseRect };
                let endRect = { ...baseRect };

                const zoomedWidth = baseRect.width / ZOOM_FACTOR;
                const zoomedHeight = baseRect.height / ZOOM_FACTOR;
                
                // Define os retângulos de início e fim com base no tipo de movimento
                switch (movement.type) {
                    case 'zoom':
                        if (movement.direction === 'in') {
                            endRect = {
                                width: zoomedWidth,
                                height: zoomedHeight,
                                x: baseRect.x + (baseRect.width - zoomedWidth) / 2,
                                y: baseRect.y + (baseRect.height - zoomedHeight) / 2
                            };
                        } else { // out
                            startRect = {
                                width: zoomedWidth,
                                height: zoomedHeight,
                                x: baseRect.x + (baseRect.width - zoomedWidth) / 2,
                                y: baseRect.y + (baseRect.height - zoomedHeight) / 2
                            };
                        }
                        break;
                    case 'pan':
                        startRect = { ...startRect, width: zoomedWidth, height: zoomedHeight };
                        endRect = { ...endRect, width: zoomedWidth, height: zoomedHeight };
                        
                        const xPanRange = baseRect.width - zoomedWidth;
                        const yPanRange = baseRect.height - zoomedHeight;
                        const centeredX = baseRect.x + xPanRange / 2;
                        const centeredY = baseRect.y + yPanRange / 2;

                        switch (movement.direction) {
                            case 'left': // imagem se move para a esquerda, então a janela de corte se move para a direita
                                startRect.x = baseRect.x;
                                endRect.x = baseRect.x + xPanRange;
                                startRect.y = endRect.y = centeredY;
                                break;
                            case 'right': // imagem se move para a direita, então a janela de corte se move para a esquerda
                                startRect.x = baseRect.x + xPanRange;
                                endRect.x = baseRect.x;
                                startRect.y = endRect.y = centeredY;
                                break;
                            case 'up': // imagem se move para cima, então a janela de corte se move para baixo
                                startRect.y = baseRect.y;
                                endRect.y = baseRect.y + yPanRange;
                                startRect.x = endRect.x = centeredX;
                                break;
                            case 'down': // imagem se move para baixo, então a janela de corte se move para cima
                                startRect.y = baseRect.y + yPanRange;
                                endRect.y = baseRect.y;
                                startRect.x = endRect.x = centeredX;
                                break;
                        }
                        break;
                }

                const interpolate = (start: number, end: number, p: number) => start + (end - start) * p;
                const sx = interpolate(startRect.x, endRect.x, progress);
                const sy = interpolate(startRect.y, endRect.y, progress);
                const sWidth = interpolate(startRect.width, endRect.width, progress);
                const sHeight = interpolate(startRect.height, endRect.height, progress);

                ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

            } else {
                ctx.fillStyle = '#333';
                ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
                ctx.fillStyle = 'white';
                ctx.font = `30px 'Montserrat', sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(`(Slide ${currentSlideIndex + 1} - Sem Imagem)`, VIDEO_WIDTH / 2, VIDEO_HEIGHT / 2);
            }

            if (withSubtitles) {
                const currentSlide = slides[currentSlideIndex];
                const narration = currentSlide.narration;
                if (narration) {
                    const slideDuration = slideDurations[currentSlideIndex].end - slideDurations[currentSlideIndex].start;
                    const timeInSlide = elapsedTime - slideDurations[currentSlideIndex].start;
                    const progress = slideDuration > 0 ? Math.min(timeInSlide / slideDuration, 1.0) : 1.0;
                    
                    drawKaraokeSubtitles(ctx, narration, progress, VIDEO_WIDTH, VIDEO_HEIGHT);
                }
            }
        }
        requestAnimationFrame(drawFrame);
    };
    requestAnimationFrame(drawFrame);

    return recordingPromise;
};

// --- FIM DO SERVIÇO DE GERAÇÃO DE VÍDEO ---


function App() {
  const [screen, setScreen] = useState<'initial' | 'editor'>('initial');
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [settings, setSettings] = useLocalStorage<Settings>('leve-edu-settings', DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [googleSlidesWebhookUrl, setGoogleSlidesWebhookUrl] = useLocalStorage<string | null>('google-slides-webhook-url', null);
  const [showSlidesIntegration, setShowSlidesIntegration] = useState(false);

  const handleGenerateStoryboard = async (script: string) => {
    if (!script.trim()) {
      alert("Por favor, insira um roteiro.");
      return;
    }

    if (settings.textModel.startsWith('gemini') && !settings.geminiApiKey) {
      alert("Por favor, insira sua chave de API da Gemini nas Configurações Avançadas.");
      return;
    }
    if (settings.textModel.startsWith('gpt') && !settings.openaiApiKey) {
        alert("Por favor, insira sua chave de API da OpenAI nas Configurações Avançadas.");
        return;
    }

    setIsLoading(true);
    setLoadingMessage("Analisando o roteiro e criando a estrutura...");
    try {
      const result = await aiService.generateStoryboardStructure(script, settings, { gemini: settings.geminiApiKey, openai: settings.openaiApiKey });
      setStoryboard(result);
      setScreen('editor');
    } catch (error) {
      console.error(error);
      alert((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleApproveAndGenerateAssets = async (currentStoryboard: Storyboard) => {
    console.log('[APP] Starting asset generation process.', { storyboard: currentStoryboard });
    setIsLoading(true);
    let storyboardWithAssets = JSON.parse(JSON.stringify(currentStoryboard));
    const apiKeys = { gemini: settings.geminiApiKey, openai: settings.openaiApiKey };

    try {
      for (let i = 0; i < storyboardWithAssets.slides.length; i++) {
        let slide = storyboardWithAssets.slides[i];
        console.log(`[APP] Processing slide ${i + 1}/${storyboardWithAssets.slides.length}`, { slideId: slide.id });

        // Generate Image
        if (settings.generateImages) {
            if (!slide.generatedImage && !slide.uploadedImage) {
                if (settings.imageModel.startsWith('imagen') && !apiKeys.gemini) {
                    throw new Error("Para gerar imagens com Imagen, por favor, insira sua chave de API da Gemini.");
                }
                if (settings.imageModel.startsWith('dall-e') && !apiKeys.openai) {
                    throw new Error("Para gerar imagens com DALL-E, por favor, insira sua chave de API da OpenAI.");
                }
                setLoadingMessage(`Gerando imagem para o slide ${i + 1}...`);
                console.log(`[APP] Calling generateImage for slide ${i + 1}. Prompt: "${slide.imagePrompt}"`);
                const imageB64 = await aiService.generateImage(slide.imagePrompt, settings.imageModel, apiKeys);
                console.log(`[APP] Successfully generated image for slide ${i + 1}.`);
                slide.generatedImage = `data:image/jpeg;base64,${imageB64}`;
            } else if (slide.uploadedImage) {
                console.log(`[APP] Skipping image generation for slide ${i + 1} (using uploaded image).`);
                slide.generatedImage = slide.uploadedImage;
            }
        } else {
            console.log(`[APP] Skipping image generation for slide ${i + 1} (setting disabled).`);
        }


        // Generate Audio
        if (settings.generateAudio && !slide.generatedAudio) {
             if ((settings.audioModel.startsWith('gemini') || settings.audioModel.startsWith('google-tts')) && !apiKeys.gemini) {
                throw new Error("Para gerar áudio com modelos do Google/Gemini, por favor, insira sua chave de API da Gemini.");
            }
            if (settings.audioModel.startsWith('gpt') && !apiKeys.openai) {
                throw new Error("Para gerar áudio com modelos da OpenAI, por favor, insira sua chave de API da OpenAI.");
            }

            setLoadingMessage(`Gerando áudio para o slide ${i + 1}...`);
            let voice = '';
            if (settings.audioModel.startsWith('gemini-2.5-flash-preview-tts')) {
                voice = settings.geminiTTSVoice;
            } else if (settings.audioModel.startsWith('google-tts')) {
                voice = settings.googleCloudVoice;
            } else {
                voice = settings.openaiVoice;
            }
            console.log(`[APP] Calling generateAudio for slide ${i + 1}. Narration: "${slide.narration}"`);
            const { audioB64, mimeType } = await aiService.generateAudio(slide.narration, voice, settings.audioModel, apiKeys);
            console.log(`[APP] Successfully generated audio for slide ${i + 1}. MimeType: ${mimeType}`);
            slide.generatedAudio = `data:${mimeType};base64,${audioB64}`;
        } else {
            console.log(`[APP] Skipping audio generation for slide ${i + 1} (setting disabled or audio already exists).`);
        }
        
        setStoryboard(JSON.parse(JSON.stringify(storyboardWithAssets)));
      }
    } catch (error) {
        console.error("[APP] CRITICAL ERROR during asset generation:", error);
        alert(`Falha ao gerar mídia: ${(error as Error).message}`);
        setStoryboard(currentStoryboard);
    } finally {
        console.log("[APP] Asset generation process finished (in finally block).");
        setIsLoading(false);
    }
  };
  
    const handleImageEdit = async (slideId: string, prompt: string) => {
        if (!settings.geminiApiKey) {
            alert("A edição de imagem requer uma chave de API da Gemini.");
            return;
        }
        setIsLoading(true);
        setLoadingMessage("Editando a imagem com IA...");
        try {
            const slide = storyboard?.slides.find(s => s.id === slideId);
            if (!slide || (!slide.generatedImage && !slide.uploadedImage)) throw new Error("Slide ou imagem não encontrados.");

            const base64Data = (slide.generatedImage || slide.uploadedImage)!.split(',')[1];
            const mimeType = (slide.generatedImage || slide.uploadedImage)!.match(/:(.*?);/)?.[1] || 'image/jpeg';

            const editedImageB64 = await aiService.editImage(base64Data, mimeType, prompt, { gemini: settings.geminiApiKey });
            
            setStoryboard(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    slides: prev.slides.map(s => s.id === slideId ? { ...s, generatedImage: `data:${mimeType};base64,${editedImageB64}` } : s)
                };
            });
        } catch (error) {
            console.error(error);
            alert((error as Error).message);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleImageRegenerate = async (slideId: string, newPrompt: string) => {
        if (settings.imageModel.startsWith('imagen') && !settings.geminiApiKey) {
            alert("Para gerar imagens com Imagen, por favor, insira sua chave de API da Gemini.");
            return;
        }
        if (settings.imageModel.startsWith('dall-e') && !settings.openaiApiKey) {
            alert("Para gerar imagens com DALL-E, por favor, insira sua chave de API da OpenAI.");
            return;
        }
        setIsLoading(true);
        setLoadingMessage("Gerando uma nova imagem...");
        try {
            const imageB64 = await aiService.generateImage(newPrompt, settings.imageModel, { gemini: settings.geminiApiKey, openai: settings.openaiApiKey });
             setStoryboard(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    slides: prev.slides.map(s => s.id === slideId ? { ...s, imagePrompt: newPrompt, generatedImage: `data:image/jpeg;base64,${imageB64}` } : s)
                };
            });
        } catch (error) {
            console.error(error);
            alert((error as Error).message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAudioRegenerate = async (slideId: string) => {
        if ((settings.audioModel.startsWith('gemini') || settings.audioModel.startsWith('google-tts')) && !settings.geminiApiKey) {
            alert("Para gerar áudio com modelos do Google/Gemini, por favor, insira sua chave de API da Gemini.");
            return;
        }
        if (settings.audioModel.startsWith('gpt') && !settings.openaiApiKey) {
            alert("Para gerar áudio com modelos da OpenAI, por favor, insira sua chave de API da OpenAI.");
            return;
        }
        setIsLoading(true);
        setLoadingMessage("Gerando novo áudio...");
        try {
            const slide = storyboard?.slides.find(s => s.id === slideId);
            if (!slide) throw new Error("Slide não encontrado.");

            let voice = '';
            if (settings.audioModel.startsWith('gemini-2.5-flash-preview-tts')) {
                voice = settings.geminiTTSVoice;
            } else if (settings.audioModel.startsWith('google-tts')) {
                voice = settings.googleCloudVoice;
            } else {
                voice = settings.openaiVoice;
            }
            const { audioB64, mimeType } = await aiService.generateAudio(slide.narration, voice, settings.audioModel, { gemini: settings.geminiApiKey, openai: settings.openaiApiKey });
             setStoryboard(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    slides: prev.slides.map(s => s.id === slideId ? { ...s, generatedAudio: `data:${mimeType};base64,${audioB64}` } : s)
                };
            });
        } catch (error) {
            console.error(error);
            alert((error as Error).message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDownload = async (finalStoryboard: Storyboard) => {
        setIsLoading(true);
        setLoadingMessage("Preparando arquivos de mídia...");
        const zip = new JSZip();

        let storyboardText = `Roteiro do Storyboard - Leve Educação\n\n`;
        storyboardText += `RACIOCÍNIO DA IA:\n${finalStoryboard.reasoning}\n\n`;
        finalStoryboard.slides.forEach((slide, i) => {
            storyboardText += `--- SLIDE ${i+1} ---\n`;
            storyboardText += `Letreiramento: ${slide.lettering}\n`;
            storyboardText += `Locução: ${slide.narration}\n`;
            storyboardText += `Descrição Técnica: ${slide.technicalDescription}\n`;
            storyboardText += `Prompt da Imagem: ${slide.imagePrompt}\n\n`;
        });
        zip.file("storyboard.txt", storyboardText);

        const assetsFolder = zip.folder("assets");
        for (let i = 0; i < finalStoryboard.slides.length; i++) {
            const slide = finalStoryboard.slides[i];
            const slideNumber = (i + 1).toString().padStart(2, '0');
            if (slide.generatedImage) {
                assetsFolder.file(`slide_${slideNumber}_imagem.jpeg`, slide.generatedImage.split(',')[1], { base64: true });
            }
            if (slide.generatedAudio) {
                const mimeType = slide.generatedAudio.match(/:(.*?);/)?.[1] || 'audio/mpeg';
                const extension = mimeType.includes('wav') ? 'wav' : 'mp3';
                assetsFolder.file(`slide_${slideNumber}_audio.${extension}`, slide.generatedAudio.split(',')[1], { base64: true });
            }
        }

        try {
            setLoadingMessage("Gerando vídeo sem legendas (pode levar um momento)...");
            const videoBlobNoSubtitles = await createStoryboardVideo(finalStoryboard.slides, false);
            zip.file("video_sem_legenda.mp4", videoBlobNoSubtitles);

            setLoadingMessage("Gerando vídeo com legendas (pode levar um momento)...");
            const videoBlobWithSubtitles = await createStoryboardVideo(finalStoryboard.slides, true);
            zip.file("video_com_legenda.mp4", videoBlobWithSubtitles);
        } catch (error) {
            console.error("Falha na geração de vídeo:", error);
            alert(`Não foi possível gerar os vídeos: ${(error as Error).message}. O ZIP será baixado com os outros arquivos.`);
        }

        setLoadingMessage("Compactando arquivos...");
        const content = await zip.generateAsync({ type: "blob" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(content);
        link.download = "storyboard_leve_educacao.zip";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setIsLoading(false);
    };

    const handleSaveWebhookUrl = (url: string) => {
        setGoogleSlidesWebhookUrl(url);
        setShowSlidesIntegration(false);
        alert('Integração com Google Slides configurada com sucesso! Agora você pode enviar seu storyboard.');
    };

    const handleSendToGoogleSlides = async (currentStoryboard: Storyboard) => {
        if (!googleSlidesWebhookUrl) {
            setShowSlidesIntegration(true);
            return;
        }

        setIsLoading(true);
        setLoadingMessage("Enviando para o Google Slides...");

        try {
            const payload = {
                tituloApresentacao: `Storyboard - ${new Date().toLocaleDateString()}`,
                slides: currentStoryboard.slides.map(slide => ({
                    lettering: slide.lettering,
                    narration: slide.narration,
                    technicalDescription: slide.technicalDescription,
                    imageBase64: slide.generatedImage || slide.uploadedImage || '',
                })),
            };

            // Envia os dados como texto plano para evitar problemas com CORS preflight no Apps Script
            const response = await fetch(googleSlidesWebhookUrl, {
                method: 'POST',
                headers: {
                  'Content-Type': 'text/plain;charset=utf-8',
                },
                body: JSON.stringify(payload),
            });

            const result = await response.json();

            if (response.ok && result.status === 'success') {
                // Sucesso! A API do script retornou um status de sucesso.
                const message = `Apresentação criada com sucesso! Você pode acessá-la em:\n\n${result.presentationUrl}`;
                alert(message);
                window.open(result.presentationUrl, '_blank');
            } else {
                // Falha! O script retornou um erro que podemos mostrar ao usuário.
                console.error("Webhook execution failed:", result);
                const errorMessage = result.message 
                    ? `Ocorreu um erro no servidor do Google Slides: ${result.message}`
                    : `Ocorreu um erro desconhecido no servidor do Google Slides. Verifique os logs de execução do seu Apps Script para mais detalhes.`;
                alert(errorMessage);
            }
            
        } catch (error) {
            console.error("Error sending to Google Slides:", error);
            alert(`Falha na comunicação com o Google Slides. Verifique sua conexão com a internet, a URL do webhook e as permissões do script. Detalhes: ${(error as Error).message}`);
        } finally {
            setIsLoading(false);
        }
    };


  return (
    <>
      {isLoading && <Loader message={loadingMessage} />}
      {showSlidesIntegration && <GoogleSlidesIntegration onSave={handleSaveWebhookUrl} onClose={() => setShowSlidesIntegration(false)} />}
      {screen === 'initial' && (
        <InitialScreen 
          settings={settings}
          onSettingsChange={setSettings}
          onGenerate={handleGenerateStoryboard}
        />
      )}
      {screen === 'editor' && storyboard && (
        <StoryboardEditor 
            initialStoryboard={storyboard}
            onApprove={handleApproveAndGenerateAssets}
            onDownload={handleDownload}
            onImageEdit={handleImageEdit}
            onImageRegenerate={handleImageRegenerate}
            onAudioRegenerate={handleAudioRegenerate}
            onSendToGoogleSlides={handleSendToGoogleSlides}
        />
      )}
    </>
  );
}

export default App;
