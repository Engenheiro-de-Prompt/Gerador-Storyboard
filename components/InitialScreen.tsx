import React, { useState } from 'react';
import { Settings } from '../types';
import { OPENAI_VOICES, GOOGLE_VOICES, GEMINI_TTS_VOICES, BRAND_COLORS, IMAGE_MODELS, AUDIO_MODELS, TEXT_MODELS } from '../constants';
import { SettingsIcon, ChevronDownIcon } from './Icons';

interface InitialScreenProps {
  settings: Settings;
  onSettingsChange: (newSettings: Settings) => void;
  onGenerate: (script: string) => void;
}

const InitialScreen: React.FC<InitialScreenProps> = ({ settings, onSettingsChange, onGenerate }) => {
  const [script, setScript] = useState('');
  const [showSettings, setShowSettings] = useState(false);

  const handleFieldChange = (field: keyof Settings, value: string | number | boolean) => {
    onSettingsChange({ ...settings, [field]: value });
  };

  const isGeminiTTS = settings.audioModel.startsWith('gemini-2.5-flash-preview-tts');
  const isGoogleCloudTTS = settings.audioModel.startsWith('google-tts');


  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4" style={{ backgroundColor: BRAND_COLORS.green.pastel }}>
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl p-8 space-y-6">
        <div className="text-center">
            <h1 className="font-display text-4xl" style={{ color: BRAND_COLORS.green.dark }}>Criador de Storyboard</h1>
            <p className="mt-2" style={{ color: BRAND_COLORS.neutral.medium }}>Cole seu roteiro abaixo para começar a mágica.</p>
        </div>
        
        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Era uma vez, em um curso sobre React..."
          className="w-full h-48 p-4 border rounded-lg focus:ring-2 focus:outline-none transition placeholder-gray-400"
          style={{ 
            backgroundColor: BRAND_COLORS.neutral.dark, 
            color: 'white', 
            borderColor: BRAND_COLORS.neutral.medium, 
            '--tw-ring-color': BRAND_COLORS.green.primary 
          } as React.CSSProperties}
        />

        <div className="flex flex-col sm:flex-row justify-between items-center space-y-4 sm:space-y-0">
            <button
                onClick={() => setShowSettings(!showSettings)}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg font-semibold transition hover:bg-opacity-80"
                style={{ backgroundColor: BRAND_COLORS.neutral.pastel, color: BRAND_COLORS.neutral.dark }}
            >
                <SettingsIcon className="w-5 h-5" />
                <span>Configurações Avançadas</span>
                <ChevronDownIcon className={`w-5 h-5 transition-transform ${showSettings ? 'rotate-180' : ''}`} />
            </button>
            <button
                onClick={() => onGenerate(script)}
                disabled={!script.trim()}
                className="px-8 py-3 rounded-lg text-white font-display text-lg transition transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:scale-100"
                style={{ backgroundColor: BRAND_COLORS.green.dark }}
            >
                Gerar Storyboard
            </button>
        </div>

        {showSettings && (
          <div className="border-t pt-6 mt-6 space-y-4 animate-fade-in-down" style={{ borderColor: BRAND_COLORS.neutral.pastel }}>
            <h3 className="font-display text-xl" style={{ color: BRAND_COLORS.blue.dark }}>Painel de Configurações</h3>
            
            <div className="p-4 rounded-lg" style={{backgroundColor: BRAND_COLORS.yellow.pastel}}>
                 <h4 className="font-semibold" style={{color: BRAND_COLORS.neutral.dark}}>Chaves de API</h4>
                 <p className="text-sm mt-1" style={{color: BRAND_COLORS.neutral.medium}}>Para utilizar os modelos de IA, forneça suas chaves de API. Elas serão salvas com segurança apenas no seu navegador.</p>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                    <div>
                        <label className="text-sm font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Google Gemini API Key</label>
                         <input 
                            type="password"
                            placeholder="Cole sua chave aqui"
                            value={settings.geminiApiKey} 
                            onChange={(e) => handleFieldChange('geminiApiKey', e.target.value)} 
                            className="w-full p-2 border rounded-md" 
                            style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                        />
                    </div>
                    <div>
                        <label className="text-sm font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>OpenAI API Key</label>
                        <input 
                            type="password"
                            placeholder="Cole sua chave aqui"
                            value={settings.openaiApiKey} 
                            onChange={(e) => handleFieldChange('openaiApiKey', e.target.value)} 
                            className="w-full p-2 border rounded-md" 
                            style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                        />
                    </div>
                 </div>
            </div>

            <div>
              <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Prompt de Roteiro</label>
              <textarea 
                value={settings.scriptPrompt} 
                onChange={(e) => handleFieldChange('scriptPrompt', e.target.value)} 
                rows={6} 
                className="w-full p-2 border rounded-md" 
                style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }} 
              />
            </div>

            <div>
              <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Prompt de Imagem</label>
              <textarea 
                value={settings.imageGenPrompt} 
                onChange={(e) => handleFieldChange('imageGenPrompt', e.target.value)} 
                rows={3} 
                className="w-full p-2 border rounded-md disabled:bg-neutral-700 disabled:text-neutral-400"
                style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                disabled={!settings.generateImages}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Nº de Slides</label>
                <input 
                  type="number" 
                  min="1" 
                  max="20" 
                  value={settings.numSlides} 
                  onChange={(e) => handleFieldChange('numSlides', parseInt(e.target.value, 10))} 
                  className="w-full p-2 border rounded-md" 
                  style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                />
              </div>

              <div>
                <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Modelo de Texto</label>
                <select 
                  value={settings.textModel} 
                  onChange={(e) => handleFieldChange('textModel', e.target.value)} 
                  className="w-full p-2 border rounded-md" 
                  style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                >
                  {TEXT_MODELS.map(model => <option key={model} value={model}>{model}</option>)}
                </select>
              </div>
              
              <div>
                <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Modelo de Imagem</label>
                <select 
                  value={settings.imageModel} 
                  onChange={(e) => handleFieldChange('imageModel', e.target.value)} 
                  className="w-full p-2 border rounded-md disabled:bg-neutral-700 disabled:text-neutral-400"
                  style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                  disabled={!settings.generateImages}
                >
                  {IMAGE_MODELS.map(model => <option key={model} value={model}>{model}</option>)}
                </select>
              </div>

              <div className="md:col-span-3 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="font-semibold flex items-center gap-3 cursor-pointer" style={{color: BRAND_COLORS.neutral.dark}}>
                    <div
                        role="switch"
                        aria-checked={settings.generateImages}
                        onClick={() => handleFieldChange('generateImages', !settings.generateImages)}
                        className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2`}
                        style={{
                            backgroundColor: settings.generateImages ? BRAND_COLORS.green.primary : BRAND_COLORS.neutral.light,
                            '--tw-ring-color': BRAND_COLORS.green.primary
                        } as React.CSSProperties}
                    >
                        <span
                            className={`${
                                settings.generateImages ? 'translate-x-6' : 'translate-x-1'
                            } inline-block w-4 h-4 transform bg-white rounded-full transition-transform`}
                        />
                    </div>
                    <span>Gerar Imagens</span>
                </label>
                <label className="font-semibold flex items-center gap-3 cursor-pointer" style={{color: BRAND_COLORS.neutral.dark}}>
                    <div
                        role="switch"
                        aria-checked={settings.generateAudio}
                        onClick={() => handleFieldChange('generateAudio', !settings.generateAudio)}
                        className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2`}
                        style={{
                            backgroundColor: settings.generateAudio ? BRAND_COLORS.green.primary : BRAND_COLORS.neutral.light,
                            '--tw-ring-color': BRAND_COLORS.green.primary
                        } as React.CSSProperties}
                    >
                        <span
                            className={`${
                                settings.generateAudio ? 'translate-x-6' : 'translate-x-1'
                            } inline-block w-4 h-4 transform bg-white rounded-full transition-transform`}
                        />
                    </div>
                    <span>Gerar Áudio</span>
                </label>
              </div>

              {settings.generateAudio && (
                <>
                  <div>
                    <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Modelo de Áudio</label>
                    <select 
                      value={settings.audioModel} 
                      onChange={(e) => handleFieldChange('audioModel', e.target.value)} 
                      className="w-full p-2 border rounded-md" 
                      style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                    >
                      {AUDIO_MODELS.map(model => <option key={model} value={model}>{model}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold block mb-1" style={{color: BRAND_COLORS.neutral.dark}}>Voz ({isGeminiTTS ? 'Gemini TTS' : isGoogleCloudTTS ? 'Google Cloud' : 'OpenAI'})</label>
                     {isGeminiTTS ? (
                        <select 
                          value={settings.geminiTTSVoice} 
                          onChange={(e) => handleFieldChange('geminiTTSVoice', e.target.value)} 
                          className="w-full p-2 border rounded-md" 
                          style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                        >
                            {GEMINI_TTS_VOICES.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                        </select>
                    ) : isGoogleCloudTTS ? (
                        <select 
                          value={settings.googleCloudVoice} 
                          onChange={(e) => handleFieldChange('googleCloudVoice', e.target.value)} 
                          className="w-full p-2 border rounded-md" 
                          style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                        >
                            {GOOGLE_VOICES.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                        </select>
                    ) : (
                        <select 
                          value={settings.openaiVoice} 
                          onChange={(e) => handleFieldChange('openaiVoice', e.target.value)} 
                          className="w-full p-2 border rounded-md" 
                          style={{ backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium }}
                        >
                            {OPENAI_VOICES.map(voice => <option key={voice} value={voice}>{voice}</option>)}
                        </select>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InitialScreen;
