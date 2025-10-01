export interface Slide {
  id: string;
  imagePrompt: string;
  narration: string;
  technicalDescription: string;
  lettering: string;
  uploadedImage?: string; // base64
  generatedImage?: string; // base64
  generatedAudio?: string; // base64
}

export interface Storyboard {
  reasoning: string;
  slides: Slide[];
}

export type LLMProvider = 'gemini' | 'openai';

export interface Settings {
  scriptPrompt: string;
  numSlides: number;
  imageGenPrompt: string;
  textModel: string;
  imageModel: string;
  generateAudio: boolean;
  generateImages: boolean;
  audioModel: string;
  openaiVoice: string;
  googleCloudVoice: string;
  geminiTTSVoice: string;
  geminiApiKey: string;
  openaiApiKey: string;
}
