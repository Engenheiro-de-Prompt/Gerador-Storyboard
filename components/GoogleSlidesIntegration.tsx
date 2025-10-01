import React, { useState } from 'react';
import { CloseIcon } from './Icons';
import { BRAND_COLORS } from '../constants';

const G_APPS_SCRIPT_CODE = `
// Constantes de Layout para o slide (formato 16:9)
const SLIDE_WIDTH_PT = 720; 
const SLIDE_HEIGHT_PT = 405;
const MARGIN = 36; // 0.5 polegadas

/**
 * Função principal que atua como o endpoint do webhook.
 * Ela é acionada quando uma requisição POST é recebida.
 * @param {Object} e - O objeto de evento da requisição.
 * @returns {ContentService.TextOutput} - Uma resposta JSON indicando sucesso ou falha.
 */
function doPost(e) {
  // Bloco try...catch para capturar qualquer erro durante a execução
  try {
    Logger.log("Webhook recebido. Processando dados...");
    
    // Validação básica do payload
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("Requisição POST inválida. Nenhum dado recebido.");
    }

    const data = JSON.parse(e.postData.contents);
    Logger.log("Dados recebidos e parseados: " + JSON.stringify(data).substring(0, 500) + "...");

    if (!data.tituloApresentacao || !data.slides || !Array.isArray(data.slides)) {
      throw new Error("Payload inválido. 'tituloApresentacao' e 'slides' (array) são obrigatórios.");
    }

    // Cria uma nova apresentação no Google Slides
    const presentation = SlidesApp.create(data.tituloApresentacao);
    Logger.log("Apresentação criada com sucesso. ID: " + presentation.getId());
    
    // Remove o slide inicial que o Google Slides cria por padrão
    const defaultSlide = presentation.getSlides()[0];
    if (defaultSlide) {
      defaultSlide.remove();
    }

    // Itera sobre cada slide enviado no payload para criar os slides na apresentação
    data.slides.forEach((slideData, index) => {
      Logger.log("Processando slide " + (index + 1) + "...");
      const slide = presentation.appendSlide(SlidesApp.PredefinedLayout.BLANK);

      // Inserir Imagem (se fornecida)
      if (slideData.imageBase64 && slideData.imageBase64.includes(',')) {
        try {
          const [meta, base64] = slideData.imageBase64.split(',');
          const imageBytes = Utilities.base64Decode(base64);
          const mimeType = meta.includes('image/png') ? MimeType.PNG : MimeType.JPEG;
          const blob = Utilities.newBlob(imageBytes, mimeType, 'slide_image.jpg');
          
          // Layout: Imagem à esquerda, ocupando metade da largura
          const imgWidth = (SLIDE_WIDTH_PT / 2) - MARGIN * 1.5;
          const imgHeight = SLIDE_HEIGHT_PT - MARGIN * 2;
          slide.insertImage(blob, MARGIN, MARGIN, imgWidth, imgHeight);
          Logger.log("Imagem inserida no slide " + (index + 1));
        } catch(imgErr) {
          Logger.log("Erro ao inserir imagem no slide " + (index + 1) + ": " + imgErr.message);
          slide.insertTextBox('Erro ao carregar imagem: ' + imgErr.message, MARGIN, MARGIN, 200, 50);
        }
      }

      // Layout: Textos à direita da imagem
      const textLeft = (SLIDE_WIDTH_PT / 2);
      let currentY = MARGIN;

      // Inserir Lettering (Texto principal na tela)
      if (slideData.lettering) {
        const shape = slide.insertTextBox(slideData.lettering, textLeft, currentY, SLIDE_WIDTH_PT / 2 - MARGIN, 60);
        const textRange = shape.getText();
        textRange.getTextStyle().setFontFamily("Exo 2").setFontSize(24).setBold(true);
        currentY += 70; // Avança a posição Y para o próximo elemento
      }

      // Inserir Narração
      if (slideData.narration) {
        const shape = slide.insertTextBox("Locução:\\n" + slideData.narration, textLeft, currentY, SLIDE_WIDTH_PT / 2 - MARGIN, 150);
        const textRange = shape.getText();
        textRange.getTextStyle().setFontFamily("Montserrat").setFontSize(12);
        // Formata o título "Locução:" para ser negrito
        textRange.getParagraphs()[0].getRange().getTextStyle().setBold(true);
        currentY += 160;
      }
      
      // Inserir Descrição Técnica
      if (slideData.technicalDescription) {
        const shape = slide.insertTextBox("Descrição Técnica:\\n" + slideData.technicalDescription, textLeft, currentY, SLIDE_WIDTH_PT / 2 - MARGIN, 100);
        const textRange = shape.getText();
        textRange.getTextStyle().setFontFamily("Montserrat").setFontSize(10);
        textRange.getParagraphs()[0].getRange().getTextStyle().setBold(true);
      }
    });

    // Prepara e retorna a resposta de sucesso em formato JSON
    const response = {
      status: 'success',
      presentationId: presentation.getId(),
      presentationUrl: presentation.getUrl(),
    };
    
    Logger.log("Processo concluído com sucesso. URL: " + presentation.getUrl());
    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    // Se ocorrer qualquer erro, registra o erro e retorna uma resposta JSON de falha
    Logger.log("ERRO: " + error.message);
    Logger.log("Stack Trace: " + error.stack);
    const errorResponse = {
      status: 'error',
      message: error.message,
      stack: error.stack,
    };
    return ContentService.createTextOutput(JSON.stringify(errorResponse))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
`;

interface GoogleSlidesIntegrationProps {
    onSave: (url: string) => void;
    onClose: () => void;
}

const GoogleSlidesIntegration: React.FC<GoogleSlidesIntegrationProps> = ({ onSave, onClose }) => {
    const [url, setUrl] = useState('');
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
        navigator.clipboard.writeText(G_APPS_SCRIPT_CODE.trim());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleSubmit = () => {
        if (url.startsWith('https://script.google.com/macros/s/') && url.endsWith('/exec')) {
            onSave(url);
        } else {
            alert('URL inválida. Certifique-se de que é a URL de implantação do Web App e termina com "/exec".');
        }
    };

    const TutorialStep: React.FC<{ number: number; title: string; children: React.ReactNode }> = ({ number, title, children }) => (
        <div className="mb-4">
            <h3 className="font-display text-lg mb-1" style={{color: BRAND_COLORS.blue.dark}}>
                <span className="bg-blue-200 text-blue-800 rounded-full w-6 h-6 inline-flex items-center justify-center mr-2">{number}</span>
                {title}
            </h3>
            <div className="pl-8 text-sm text-gray-700 space-y-1">
                {children}
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 animate-fade-in-fast" onClick={onClose}>
            <div className="bg-white rounded-lg p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="font-display text-2xl" style={{color: BRAND_COLORS.green.dark}}>Integração com Google Slides</h2>
                    <button onClick={onClose}><CloseIcon className="w-6 h-6 text-gray-500 hover:text-gray-800"/></button>
                </div>
                <p className="mb-4 text-gray-600">Siga estes passos uma única vez para conectar a ferramenta ao seu Google Drive e gerar apresentações automaticamente.</p>
                
                <TutorialStep number={1} title="Abra o Google Apps Script">
                    <p>Acesse <a href="https://script.google.com/home/my" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">script.google.com</a> e clique em <strong>"Novo projeto"</strong>.</p>
                </TutorialStep>
                
                <TutorialStep number={2} title="Copie e Cole o Código">
                    <p>Apague todo o código de exemplo no editor e cole o código abaixo.</p>
                    <div className="relative my-2">
                        <pre className="bg-gray-800 text-white p-4 rounded-md text-xs overflow-x-auto max-h-48">
                            <code>{G_APPS_SCRIPT_CODE.trim()}</code>
                        </pre>
                        <button onClick={handleCopy} className="absolute top-2 right-2 bg-gray-600 text-white px-2 py-1 rounded text-xs hover:bg-gray-500">
                            {copied ? 'Copiado!' : 'Copiar'}
                        </button>
                    </div>
                </TutorialStep>

                <TutorialStep number={3} title="Implante como Web App">
                     <p>1. Clique em <strong>"Implantar"</strong> no canto superior direito e selecione <strong>"Nova implantação"</strong>.</p>
                     <p>2. Clique no ícone de engrenagem (⚙️) ao lado de "Selecione o tipo" e escolha <strong>"App da Web"</strong>.</p>
                     <p>3. Nas configurações, defina:</p>
                     <ul className="list-disc pl-5">
                        <li><strong>Executar como:</strong> "Eu (seu-email@gmail.com)"</li>
                        <li><strong>Quem pode acessar:</strong> "Qualquer pessoa"</li>
                     </ul>
                     <p>4. Clique em <strong>"Implantar"</strong>.</p>
                </TutorialStep>

                <TutorialStep number={4} title="Autorize e Copie a URL">
                    <p>1. O Google pedirá permissão para o script acessar seus dados. Clique em <strong>"Autorizar acesso"</strong> e siga as etapas (pode ser necessário ir em "Avançado" e "Acessar projeto sem título (não seguro)").</p>
                    <p>2. Após a autorização, uma janela aparecerá com a <strong>URL do app da Web</strong>. Copie essa URL.</p>
                    <p className="mt-2 p-2 rounded-md bg-yellow-100 text-yellow-800">
                        <strong>Dica:</strong> Se a integração falhar, verifique os logs de execução no editor do Apps Script. Clique no ícone de relógio (<strong>Execuções</strong>) no menu à esquerda para ver os detalhes e erros de cada tentativa.
                    </p>
                </TutorialStep>

                <TutorialStep number={5} title="Cole a URL e Conecte">
                    <p>Cole a URL do seu Web App no campo abaixo e clique em "Conectar".</p>
                     <div className="flex items-center gap-2 mt-2">
                        <input 
                            type="text"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://script.google.com/macros/s/..."
                            className="w-full p-2 border rounded-md"
                            style={{borderColor: BRAND_COLORS.neutral.medium}}
                        />
                        <button 
                            onClick={handleSubmit} 
                            disabled={!url}
                            className="px-6 py-2 rounded-lg text-white font-display transition disabled:bg-gray-400" 
                            style={{backgroundColor: BRAND_COLORS.green.dark}}
                        >
                            Conectar
                        </button>
                     </div>
                </TutorialStep>
            </div>
        </div>
    );
};

export default GoogleSlidesIntegration;
