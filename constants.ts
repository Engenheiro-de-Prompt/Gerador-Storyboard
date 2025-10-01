import { Settings } from './types';

export const BRAND_COLORS = {
  green: {
    primary: '#278b2c',
    dark: '#154416',
    light: '#a9d1ab',
    pastel: '#e9f3ea',
  },
  blue: {
    primary: '#27418b',
    dark: '#112656',
    light: '#a9b3d1',
    pastel: '#eaeaf4',
  },
  neutral: {
    medium: '#445060',
    dark: '#1f2333',
    light: '#b4b9bf',
    pastel: '#ecedf1',
  },
  yellow: {
    primary: '#f4cc22',
    medium: '#f9e387',
    pastel: '#fdf3ca',
  },
  red: {
    primary: '#ff7e60',
    dark: '#721717',
    light: '#f3c0b9',
    pastel: '#f7ecea',
  },
};

export const TEXT_MODELS = ['gemini-2.5-flash', 'gpt-5-mini-2025-08-07'];
export const IMAGE_MODELS = ['imagen-4.0-generate-001', 'dall-e-3'];
export const AUDIO_MODELS = ['gemini-2.5-flash-preview-tts', 'gpt-4o-mini-tts', 'google-tts-1', 'tts-1'];

export const OPENAI_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer', 'coral', 'ash', 'ballad', 'sage'];
export const GOOGLE_VOICES = ['pt-BR-Wavenet-A', 'pt-BR-Wavenet-B', 'pt-BR-Standard-A', 'pt-BR-Standard-B', 'pt-BR-Standard-C'];
export const GEMINI_TTS_VOICES = [
    'Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 
    'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 
    'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 
    'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'
];


export const DEFAULT_SETTINGS: Settings = {
  scriptPrompt: `Você é um designer instrucional da Leve Educação. Sua tarefa é criar um storyboard para um curso a partir de um roteiro fornecido.

O roteiro é:
---
{Variavel_dinamica_roteiro}
---

Divida o conteúdo em exatamente {Variavel_dinamica_numero_de_slides} slides. Para cada slide, forneça:
1.  "imagePrompt": Um prompt detalhado e evocativo para um gerador de imagens de IA criar uma imagem de fundo que represente visualmente o conteúdo do slide. A imagem não deve conter texto. Use o seguinte guia de estilo para criar o prompt: {Variavel_dinamica_prompt_imagem}.
2.  "narration": O texto exato da locução para o slide.
3.  "lettering": Um texto curto e impactante para aparecer na tela (lettering). Máximo de 10 palavras.
4.  "technicalDescription": Deixe este campo como uma string vazia.`,
  numSlides: 3,
  imageGenPrompt: "Fotografia realista e cinematográfica de alta resolução de um projeto de energia renovável (eólica ou solar) no sertão brasileiro. O cenário exibe a vegetação típica da caatinga sob um céu azul e ensolarado. Em primeiro plano, trabalhadores brasileiros, homens e mulheres com traços diversos, vestindo equipamentos de proteção individual (EPIs) completos (capacetes, luvas, coletes de segurança), estão ativamente engajados no trabalho, como a montagem de painéis solares ou a manutenção de uma turbina eólica. A imagem deve ser didática, ilustrando claramente o conteúdo da narração com foco na segurança, colaboração e na tecnologia aplicada em um ambiente de trabalho real.",
  textModel: 'gemini-2.5-flash',
  imageModel: 'imagen-4.0-generate-001',
  generateAudio: false,
  generateImages: true,
  audioModel: 'gemini-2.5-flash-preview-tts',
  openaiVoice: 'alloy',
  googleCloudVoice: 'pt-BR-Wavenet-A',
  geminiTTSVoice: 'Kore',
  geminiApiKey: '',
  openaiApiKey: '',
};
