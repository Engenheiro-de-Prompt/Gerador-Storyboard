


import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Storyboard, Slide } from '../types';
import { BRAND_COLORS } from '../constants';
import { BrainIcon, PlusIcon, TrashIcon, DownloadIcon, EyeIcon, PencilIcon, SparklesIcon, PlayIcon, UploadIcon, CloseIcon, PauseIcon, GoogleSlidesIcon } from './Icons';

// Helper to convert file to base64
const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve((reader.result as string));
    reader.onerror = error => reject(error);
});


// Storyboard Player Component
const StoryboardPlayer: React.FC<{ slides: Slide[], onClose: () => void }> = ({ slides, onClose }) => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(true);
    const audioRef = useRef<HTMLAudioElement>(null);
    const timeoutRef = useRef<number | null>(null);

    const goToNext = useCallback(() => {
        if (currentIndex < slides.length - 1) {
            setCurrentIndex(prev => prev + 1);
        } else {
            setIsPlaying(false); // End of storyboard
        }
    }, [currentIndex, slides.length]);
    
    useEffect(() => {
        const slide = slides[currentIndex];
        const audio = audioRef.current;

        // Abort if refs or slide are not ready
        if (!audio || !slide) return;
        
        // This effect is the single source of truth for playback.
        // It replaces the previous logic which had play/pause calls in multiple places,
        // causing a race condition and the "interrupted by a call to pause" error.
        
        // Always clean up previous timers.
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }

        if (isPlaying) {
            if (slide.generatedAudio) {
                // We are supposed to be playing audio.
                // Set source only if it's different to avoid re-loading.
                if (audio.src !== slide.generatedAudio) {
                    audio.src = slide.generatedAudio;
                }
                const playPromise = audio.play();
                if (playPromise !== undefined) {
                    playPromise.catch(error => {
                        console.error("Audio playback failed.", error);
                        // If autoplay fails (e.g., browser policy), update state to show paused UI.
                        setIsPlaying(false);
                    });
                }
            } else {
                // We are supposed to be "playing" a slide without audio. Use a timer.
                timeoutRef.current = window.setTimeout(goToNext, 5000);
            }
        } else {
            // We are supposed to be paused.
            audio.pause();
        }
        
        // Cleanup function: runs when dependencies change or component unmounts.
        // Ensures we don't leave audio playing or a timer running.
        return () => {
            audio.pause();
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, [currentIndex, isPlaying, slides, goToNext]);
    
    const handleTogglePlay = () => {
        // This function now only manages the isPlaying state.
        // The useEffect hook above handles the actual playback logic.
        setIsPlaying(prev => !prev);
    }
    
    const currentSlide = slides[currentIndex];
    if (!currentSlide) return null;

    return (
        <div className="fixed inset-0 bg-black/90 flex flex-col items-center justify-center z-50 p-4 animate-fade-in-fast">
            <button onClick={onClose} className="absolute top-4 right-4 text-white hover:text-gray-300 z-10">
                <CloseIcon className="w-8 h-8"/>
            </button>
            <div className="w-full max-w-6xl aspect-video bg-black rounded-lg shadow-2xl relative flex items-center justify-center">
                <img src={currentSlide.generatedImage || currentSlide.uploadedImage} alt="Slide visual" className="max-w-full max-h-full object-contain" />
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6">
                    <p className="text-white text-2xl font-display text-center drop-shadow-lg">{currentSlide.lettering}</p>
                </div>
                 <audio ref={audioRef} onEnded={goToNext} />
            </div>
            <div className="w-full max-w-6xl mt-4 flex items-center justify-center gap-4">
                <button onClick={handleTogglePlay} className="text-white">
                    {isPlaying ? <PauseIcon className="w-10 h-10"/> : <PlayIcon className="w-10 h-10"/>}
                </button>
                <div className="flex items-center gap-2">
                    {slides.map((_, i) => (
                        <div key={i} className={`w-3 h-3 rounded-full transition ${i === currentIndex ? 'bg-white' : 'bg-white/30'}`} />
                    ))}
                </div>
            </div>
        </div>
    )
}


// Slide Canvas Component
const SlideCanvas: React.FC<{ slide: Slide; isFinal: boolean; onUpdate: (field: keyof Slide, value: string) => void; onUploadImage: (base64: string) => void; }> = ({ slide, isFinal, onUpdate, onUploadImage }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleUploadClick = () => fileInputRef.current?.click();
    
    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const base64 = await toBase64(file);
            onUploadImage(base64);
        }
    };

    const EditableText = ({ title, value, field, rows = 2 }: { title: string, value: string, field: keyof Slide, rows?: number }) => (
        <div className="bg-white/80 backdrop-blur-sm p-2 rounded-md shadow h-full flex flex-col">
            <label className="text-xs font-bold font-display" style={{ color: BRAND_COLORS.blue.primary }}>{title}</label>
            <textarea
                value={value}
                onChange={e => onUpdate(field, e.target.value)}
                rows={rows}
                className="w-full bg-transparent text-sm focus:outline-none resize-none flex-grow"
                style={{ color: BRAND_COLORS.neutral.dark }}
            />
        </div>
    );
    
    return (
        <div className="w-full max-w-5xl mx-auto flex flex-col">
            {/* Top: Image Area 16:9 */}
            <div className="aspect-video w-full bg-neutral-200 rounded-lg shadow-inner flex flex-col p-1 relative overflow-hidden" style={{backgroundColor: BRAND_COLORS.neutral.pastel}}>
                <div className="w-full h-full bg-white/80 backdrop-blur-sm rounded-md shadow relative">
                    <label className="absolute top-1 left-2 text-xs font-bold font-display" style={{ color: BRAND_COLORS.blue.primary }}>Imagem</label>
                    {isFinal ? (
                        <div className="absolute inset-0">
                           {(slide.generatedImage || slide.uploadedImage) ? (
                                <img src={slide.generatedImage || slide.uploadedImage} alt="Slide background" className="w-full h-full object-cover rounded-md" />
                           ) : (
                                <div className="w-full h-full bg-gray-200 flex items-center justify-center rounded-md">
                                    <p className="text-gray-500 font-semibold">Sem imagem gerada</p>
                                </div>
                           )}
                           <div className="absolute top-2 left-2 bg-black/50 text-white py-1 px-3 rounded-md text-sm max-w-[80%]">
                               {slide.lettering}
                           </div>
                        </div>
                    ) : (
                         <>
                             {slide.uploadedImage ? (
                                <div className="w-full h-full relative">
                                    <img src={slide.uploadedImage} alt="Uploaded preview" className="w-full h-full object-cover rounded-md" />
                                    <button 
                                        onClick={() => onUpdate('uploadedImage', '')}
                                        className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full hover:bg-red-700 transition-transform transform hover:scale-110"
                                        aria-label="Remove uploaded image"
                                    >
                                        <CloseIcon className="w-4 h-4" />
                                    </button>
                                </div>
                            ) : (
                                <textarea value={slide.imagePrompt} onChange={e => onUpdate('imagePrompt', e.target.value)} className="w-full h-full bg-transparent text-sm focus:outline-none resize-none p-2 pt-8" style={{ color: BRAND_COLORS.neutral.dark }}/>
                            )}
                             <div className="absolute top-2 left-2 bg-black/30 py-1 px-3 rounded-md text-sm text-white pointer-events-none z-10 max-w-[80%] backdrop-blur-sm">
                               {slide.lettering || "Seu lettering aqui..."}
                             </div>
                             <button onClick={handleUploadClick} className="absolute bottom-2 right-2 flex items-center gap-2 text-xs px-2 py-1 rounded transition hover:opacity-90 z-10" style={{backgroundColor: BRAND_COLORS.blue.light, color: BRAND_COLORS.blue.dark}}>
                               <UploadIcon className="w-4 h-4" /> {slide.uploadedImage ? 'Trocar Imagem' : 'Upload'}
                             </button>
                             <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*"/>
                         </>
                    )}
                </div>
            </div>
            {/* Bottom: Text Areas */}
            <div className="grid grid-cols-12 gap-2 mt-2">
                <div className="col-span-12 lg:col-span-6"><EditableText title="Locução" value={slide.narration} field="narration" rows={4} /></div>
                <div className="col-span-12 sm:col-span-6 lg:col-span-3"><EditableText title="Descrição Técnica" value={slide.technicalDescription} field="technicalDescription" rows={4} /></div>
                <div className="col-span-12 sm:col-span-6 lg:col-span-3"><EditableText title="Letering da Tela" value={slide.lettering} field="lettering" rows={4} /></div>
            </div>
        </div>
    );
};


// Main Editor Component
const StoryboardEditor: React.FC<StoryboardEditorProps> = ({ initialStoryboard, onApprove, onDownload, onImageEdit, onImageRegenerate, onAudioRegenerate, onSendToGoogleSlides }) => {
    const [storyboard, setStoryboard] = useState<Storyboard>(initialStoryboard);
    const [selectedSlideId, setSelectedSlideId] = useState<string | null>(initialStoryboard.slides[0]?.id || null);
    const [isFinal, setIsFinal] = useState(false);
    const [showReasoning, setShowReasoning] = useState(false);
    const [showPlayer, setShowPlayer] = useState(false);
    const [editImagePrompt, setEditImagePrompt] = useState("");
    const [regenImagePrompt, setRegenImagePrompt] = useState("");

    // FIX: Sync internal state with prop changes from the parent component (App.tsx).
    // This is crucial for reflecting the newly generated assets in the UI after
    // the 'handleApproveAndGenerateAssets' process completes.
    useEffect(() => {
        setStoryboard(initialStoryboard);
    }, [initialStoryboard]);

    const selectedSlide = storyboard.slides.find(s => s.id === selectedSlideId);

    useEffect(() => {
        const hasAssets = storyboard.slides.some(s => s.generatedImage || s.generatedAudio);
        setIsFinal(hasAssets);
    }, [storyboard]);

    useEffect(() => {
       if (selectedSlide) {
           setRegenImagePrompt(selectedSlide.imagePrompt);
       }
    }, [selectedSlideId, selectedSlide]);

    const updateSlide = useCallback((slideId: string, field: keyof Slide, value: string) => {
        setStoryboard(prev => ({
            ...prev,
            slides: prev.slides.map(s => s.id === slideId ? { ...s, [field]: value } : s)
        }));
    }, []);
    
    const addSlide = () => {
        const newSlide: Slide = { id: crypto.randomUUID(), imagePrompt: 'Nova imagem conceitual.', narration: 'Nova narração.', lettering: 'Novo texto.', technicalDescription: '' };
        const currentIndex = storyboard.slides.findIndex(s => s.id === selectedSlideId);
        const newSlides = [...storyboard.slides];
        newSlides.splice(currentIndex + 1, 0, newSlide);
        setStoryboard({ ...storyboard, slides: newSlides });
        setSelectedSlideId(newSlide.id);
    };

    const deleteSlide = (slideId: string) => {
        if(storyboard.slides.length <= 1) {
            alert("O storyboard deve ter pelo menos um slide.");
            return;
        }
        setStoryboard(prev => ({...prev, slides: prev.slides.filter(s => s.id !== slideId)}));
        if(selectedSlideId === slideId) {
            setSelectedSlideId(storyboard.slides.filter(s => s.id !== slideId)[0].id);
        }
    };
    
    return (
        <div className="w-full h-screen flex flex-col p-4 gap-4" style={{ backgroundColor: BRAND_COLORS.green.pastel }}>
            {showPlayer && <StoryboardPlayer slides={storyboard.slides} onClose={() => setShowPlayer(false)} />}
            <header className="flex justify-between items-center bg-white p-3 rounded-lg shadow-md">
                 <h1 className="font-display text-2xl" style={{color: BRAND_COLORS.green.dark}}>Editor de Storyboard</h1>
                 <div className="flex items-center gap-4">
                     <button onClick={() => setShowReasoning(true)} className="flex items-center gap-2 text-sm font-semibold p-2 rounded-md transition" style={{backgroundColor: BRAND_COLORS.blue.pastel, color: BRAND_COLORS.blue.dark}}><BrainIcon className="w-5 h-5" /> Visualizar Raciocínio</button>
                    {!isFinal ? (
                        <button onClick={() => onApprove(storyboard)} className="px-6 py-2 rounded-lg text-white font-display transition transform hover:scale-105" style={{ backgroundColor: BRAND_COLORS.green.dark }}>Aprovar e Gerar Mídia</button>
                    ) : (
                        <div className="flex gap-2">
                             <button onClick={() => setShowPlayer(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-white font-semibold transition" style={{ backgroundColor: BRAND_COLORS.blue.primary }}><EyeIcon className="w-5 h-5" /> Assistir</button>
                             <button onClick={() => onDownload(storyboard)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-white font-semibold transition" style={{ backgroundColor: BRAND_COLORS.green.dark }}><DownloadIcon className="w-5 h-5" /> Baixar</button>
                             <button onClick={() => onSendToGoogleSlides(storyboard)} className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition" style={{ backgroundColor: '#f4b400', color: BRAND_COLORS.neutral.dark }}><GoogleSlidesIcon className="w-5 h-5" /> Enviar para Google Slides</button>
                        </div>
                    )}
                 </div>
            </header>
            
            <main className="flex-grow flex gap-4 overflow-hidden">
                <aside className="w-64 flex-shrink-0 bg-white p-2 rounded-lg shadow-md flex flex-col">
                    <h2 className="font-display p-2" style={{color: BRAND_COLORS.neutral.dark}}>Slides</h2>
                    <div className="flex-grow overflow-y-auto pr-1">
                        {storyboard.slides.map((slide, index) => (
                            <div key={slide.id} onClick={() => setSelectedSlideId(slide.id)} className={`p-2 mb-2 rounded-md cursor-pointer border-2 flex items-center justify-between transition ${selectedSlideId === slide.id ? 'border-green-500' : 'border-transparent'}`} style={{backgroundColor: selectedSlideId === slide.id ? BRAND_COLORS.green.pastel : BRAND_COLORS.neutral.pastel }}>
                                <div className="flex items-center gap-3">
                                   <div className="font-bold font-display text-lg" style={{color: BRAND_COLORS.green.dark}}>{index + 1}</div>
                                   <div className="text-sm truncate w-32">{slide.lettering}</div>
                                </div>
                                <button onClick={(e) => { e.stopPropagation(); deleteSlide(slide.id);}} className="text-red-400 hover:text-red-600 opacity-50 hover:opacity-100"><TrashIcon className="w-4 h-4"/></button>
                            </div>
                        ))}
                    </div>
                    <button onClick={addSlide} className="flex items-center justify-center gap-2 p-2 rounded-md mt-2 text-sm transition" style={{backgroundColor: BRAND_COLORS.green.light, color: BRAND_COLORS.green.dark}}><PlusIcon className="w-4 h-4"/> Adicionar Slide</button>
                </aside>

                <section className="flex-grow flex items-start justify-center overflow-y-auto py-2">
                    {selectedSlide && <SlideCanvas 
                        slide={selectedSlide} 
                        isFinal={isFinal}
                        onUpdate={(field, value) => updateSlide(selectedSlideId!, field, value)}
                        onUploadImage={(base64) => updateSlide(selectedSlideId!, 'uploadedImage', base64)}
                        />}
                </section>

                {isFinal && selectedSlide && (
                    <aside className="w-72 flex-shrink-0 bg-white p-3 rounded-lg shadow-md overflow-y-auto">
                        <h2 className="font-display mb-4" style={{color: BRAND_COLORS.neutral.dark}}>Edição de Mídia</h2>
                        <div className="space-y-4">
                            <div>
                                <h3 className="font-semibold text-sm mb-1 flex items-center gap-2"><PencilIcon className="w-4 h-4" /> Editar Imagem</h3>
                                <textarea placeholder="Ex: adicione um sol no céu" value={editImagePrompt} onChange={e => setEditImagePrompt(e.target.value)} rows={2} className="w-full text-sm p-2 border rounded-md placeholder-gray-400" style={{backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium}} />
                                <button onClick={() => onImageEdit(selectedSlide.id, editImagePrompt)} disabled={!editImagePrompt.trim()} className="w-full mt-1 text-sm p-2 rounded-md disabled:opacity-50 text-white" style={{backgroundColor: BRAND_COLORS.blue.primary}}>Aplicar Edição</button>
                            </div>
                            <div>
                                <h3 className="font-semibold text-sm mb-1 flex items-center gap-2"><SparklesIcon className="w-4 h-4" /> Gerar Nova Imagem</h3>
                                <textarea value={regenImagePrompt} onChange={e => setRegenImagePrompt(e.target.value)} rows={3} className="w-full text-sm p-2 border rounded-md" style={{backgroundColor: BRAND_COLORS.neutral.dark, color: 'white', borderColor: BRAND_COLORS.neutral.medium}}/>
                                <button onClick={() => onImageRegenerate(selectedSlide.id, regenImagePrompt)} disabled={!regenImagePrompt.trim()} className="w-full mt-1 text-sm p-2 rounded-md disabled:opacity-50" style={{backgroundColor: BRAND_COLORS.yellow.medium, color: BRAND_COLORS.neutral.dark}}>Gerar</button>
                            </div>
                             <div>
                                <h3 className="font-semibold text-sm mb-1 flex items-center gap-2"><PlayIcon className="w-4 h-4" /> Gerar Novo Áudio</h3>
                                <p className="text-xs text-gray-500 mb-1">Gera um novo áudio para o texto de locução atual.</p>
                                <button onClick={() => onAudioRegenerate(selectedSlide.id)} className="w-full mt-1 text-sm p-2 rounded-md text-white" style={{backgroundColor: BRAND_COLORS.green.primary}}>Gerar Áudio</button>
                            </div>
                        </div>
                    </aside>
                )}
            </main>

             {showReasoning && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowReasoning(false)}>
                    <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                         <div className="flex justify-between items-center mb-4">
                            <h2 className="font-display text-2xl" style={{color: BRAND_COLORS.blue.dark}}>Raciocínio da IA</h2>
                            <button onClick={() => setShowReasoning(false)}><CloseIcon className="w-6 h-6 text-gray-500 hover:text-gray-800"/></button>
                        </div>
                        <pre className="whitespace-pre-wrap bg-gray-100 p-4 rounded-md text-sm">{storyboard.reasoning}</pre>
                    </div>
                </div>
            )}
        </div>
    );
};

interface StoryboardEditorProps {
    initialStoryboard: Storyboard;
    onApprove: (storyboard: Storyboard) => void;
    onDownload: (storyboard: Storyboard) => void;
    onImageEdit: (slideId: string, prompt: string) => Promise<void>;
    onImageRegenerate: (slideId: string, newPrompt: string) => Promise<void>;
    onAudioRegenerate: (slideId: string) => Promise<void>;
    onSendToGoogleSlides: (storyboard: Storyboard) => void;
}

export default StoryboardEditor;