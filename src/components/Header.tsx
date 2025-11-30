
import React, { useMemo } from 'react';
import { SchedulerEvent } from '../types';
import { Icon } from './Icon';

// Array de temas com 6 novas opções adicionadas no final
const themes = [
    { id: 'dark-theme', name: 'Roadic Padrão', color: '#1B263B', textColor: '#E0E1DD' },
    { id: 'light-theme', name: 'Claro Clássico', color: '#FFFFFF', textColor: '#1F2937' },
    { id: 'azul-foco-theme', name: 'Azul Foco', color: '#112233', textColor: '#E0E0E0' },
    { id: 'verde-radio-theme', name: 'Verde Rádio', color: '#2a3a37', textColor: '#e0e0e0' },
    { id: 'ambar-vintage-theme', name: 'Âmbar Vintage', color: '#403225', textColor: '#e0d9d0' },
    { id: 'cinza-studio-theme', name: 'Cinza Studio', color: '#323232', textColor: '#E0E0E0' },
    { id: 'roxo-neon-theme', name: 'Roxo Neon', color: '#240046', textColor: '#e0c3fc' },
    { id: 'cafe-aconchego-theme', name: 'Café Aconchego', color: '#4e342e', textColor: '#d7ccc8' },
    { id: 'glamour-rose-theme', name: 'Glamour Rosé', color: '#642a49', textColor: '#f5e6ee' },
    // --- NOVOS TEMAS ADICIONADOS ---
    { id: 'oceano-profundo-theme', name: 'Oceano Profundo', color: '#003B46', textColor: '#C4DFE6' },
    { id: 'por-do-sol-vibrante-theme', name: 'Pôr do Sol Vibrante', color: '#8C2B39', textColor: '#F2E2CE' },
    { id: 'floresta-serena-theme', name: 'Floresta Serena', color: '#2F4F4F', textColor: '#E0EEE0' },
    { id: 'grafite-elegante-theme', name: 'Grafite Elegante', color: '#36454F', textColor: '#EAEAEA' },
    { id: 'menta-refrescante-theme', name: 'Menta Refrescante', color: '#2E8B57', textColor: '#F0FFF0' },
    { id: 'rubi-intenso-theme', name: 'Rubi Intenso', color: '#7B1113', textColor: '#F5DEB3' },
    { id: 'dark-absoluto-theme', name: 'Dark Absoluto', color: '#0d0d0d', textColor: '#EAEAEA' },
];

export const Header = ({ 
    onSavePlaylist, 
    onOpenScheduler,
    onOpenGenerator,
    onLoadPlaylist,
    onOpenTransmissao,
    onOpenOptions,
    onOpenLayoutOptions,
    onOpenFadeOptions,
    onOpenDSP,
    onOpenTeaser,
    onOpenStreamModal,
    onOpenTickerOptions,
    onOpenRepetitionRules,
    onOpenReports,
    onOpenCoPilot,
    onOpenRadioProgram,
    onOpenRecordingModal,
    onOpenAILogs,
    onOpenCommercialContracts,
    onOpenLibraryManager,
    onOpenTagsManager, 
    onOpenAddNote, 
    onOpenAbout,
    upcomingEventInfo,
    currentProgramName,
    isBroadcasting,
    activeTheme,
    onThemeChange,
    isApiKeyMissing,
    location,
    weather,
    formattedDate,
    formattedTime,
    time,
    refreshLocation,
}: { 
    onSavePlaylist: () => void; 
    onOpenScheduler: () => void;
    onOpenGenerator: () => void;
    onLoadPlaylist: () => void;
    onOpenTransmissao: () => void;
    onOpenOptions: () => void;
    onOpenLayoutOptions: () => void;
    onOpenFadeOptions: () => void;
    onOpenDSP: () => void;
    onOpenTeaser: () => void;
    onOpenStreamModal: () => void;
    onOpenTickerOptions: () => void;
    onOpenRepetitionRules: () => void;
    onOpenReports: () => void;
    onOpenCoPilot: () => void;
    onOpenRadioProgram: () => void;
    onOpenRecordingModal: () => void;
    onOpenAILogs: () => void;
    onOpenCommercialContracts: () => void;
    onOpenLibraryManager: () => void;
    onOpenTagsManager: () => void; 
    onOpenAddNote: () => void; 
    onOpenAbout: () => void;
    upcomingEventInfo: { event: SchedulerEvent; nextRunTime: Date } | null;
    currentProgramName: string | null;
    isBroadcasting: boolean;
    activeTheme: string;
    onThemeChange: (themeId: string) => void;
    isApiKeyMissing: boolean;
    location: string;
    weather: string;
    formattedDate: string;
    formattedTime: string;
    time: Date;
    refreshLocation: () => void;
}) => {
    const showBanner = useMemo(() => {
        if (!upcomingEventInfo) return false;
        const secondsUntil = (upcomingEventInfo.nextRunTime.getTime() - time.getTime()) / 1000;
        return secondsUntil > 0 && secondsUntil <= 10;
    }, [upcomingEventInfo, time]);

    const handleAboutClick = () => {
        console.log("Header: Botão 'Sobre' clicado");
        onOpenAbout();
    };

    return (
        <header className="app-header">
            {showBanner && upcomingEventInfo && (
                <div className="event-alert-banner">
                    <Icon name="campaign" />
                    <span>A SEGUIR: {upcomingEventInfo.event.name} às {upcomingEventInfo.nextRunTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
            )}
            <div className="header-main-content">
                <div className="logo-container">
                    <div className="roadic-logo">
                       <div className="logo-icon red"><Icon name="graphic_eq"/></div>
                       <div className="logo-icon blue"><Icon name="settings_input_hdmi"/></div>
                       <span className="logo-text">ROADIC</span>
                    </div>
                </div>
                <nav className="app-nav">
                    <div className="nav-item-dropdown">
                        <div className="nav-item"><Icon name="folder_open"/> Arquivo</div>
                        <div className="dropdown-content">
                            <div className="dropdown-item" onClick={onLoadPlaylist}>Carregar Playlist...</div>
                            <div className="dropdown-item" onClick={onSavePlaylist}>Salvar Playlist...</div>
                            <div className="dropdown-item" onClick={onOpenGenerator}>Gerador de Playlists</div>
                             <div className="dropdown-item" onClick={onOpenRecordingModal}><Icon name="fiber_manual_record"/> Gravar Programação...</div>
                        </div>
                    </div>
                    <div className="nav-item" onClick={onOpenScheduler}><Icon name="calendar_month"/> Agendador</div>
                    <div className="nav-item" onClick={onOpenTransmissao}><Icon name="sensors"/> Transmissão</div>
                     <div className="nav-item-dropdown">
                        <div className="nav-item"><Icon name="apps"/> Utilitários</div>
                        <div className="dropdown-content">
                            <div className="dropdown-item" onClick={onOpenAddNote}><Icon name="announcement"/> Adicionar Nota / Pause</div>
                            <div className="dropdown-item" onClick={onOpenTagsManager}><Icon name="label"/> Gerenciar Tags Musicais</div>
                            <div className="dropdown-item" onClick={onOpenCommercialContracts}><Icon name="request_quote"/> Gerenciar Contratos</div>
                            <div className="dropdown-item" onClick={onOpenDSP}><Icon name="equalizer"/> Processamento de Áudio (DSP)</div>
                            <div className="dropdown-item" onClick={onOpenCoPilot}><Icon name="support_agent"/> Co-piloto IA (Conteúdo)</div>
                            <div className="dropdown-item" onClick={onOpenRadioProgram}><Icon name="event_note"/> Programação da Rádio</div>
                            <div className="dropdown-item" onClick={onOpenAILogs}><Icon name="history"/> Histórico da IA</div>
                            <div className="dropdown-item" onClick={onOpenTeaser}>Adicionar Teaser</div>
                            <div className="dropdown-item" onClick={onOpenStreamModal}>Adicionar Stream Ao Vivo</div>
                            <div className="dropdown-item" onClick={onOpenTickerOptions}>Gerador de Caracteres</div>
                            <div className="dropdown-item" onClick={onOpenRepetitionRules}>Regras de Repetição</div>
                            <div className="dropdown-item" onClick={onOpenFadeOptions}>Opções de Transição</div>
                            <div className="dropdown-item" onClick={onOpenReports}><Icon name="analytics"/> Relatórios e Histórico</div>
                        </div>
                    </div>
                    <div className="nav-item-dropdown">
                        <div className="nav-item"><Icon name="palette"/> Temas</div>
                        <div className="dropdown-content theme-selector-dropdown">
                            <div className="theme-selector-grid">
                                {themes.map(theme => (
                                    <div 
                                        key={theme.id}
                                        className={`theme-swatch ${activeTheme === theme.id ? 'active' : ''}`}
                                        title={theme.name}
                                        onClick={() => onThemeChange(theme.id)}
                                    >
                                        <div className="theme-swatch-color" style={{ backgroundColor: theme.color }}>
                                             <Icon name="check" style={{ color: theme.textColor }}/>
                                        </div>
                                        <span className="theme-swatch-label">{theme.name}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="nav-item-dropdown">
                        <div className="nav-item"><Icon name="settings"/> Opções</div>
                         <div className="dropdown-content">
                            <div className="dropdown-item" onClick={onOpenOptions}>Opções Gerais</div>
                            <div className="dropdown-item" onClick={onOpenLayoutOptions}>Layout da Interface</div>
                            <div className="dropdown-item" onClick={handleAboutClick}>Sobre o Roadic Studio</div>
                        </div>
                    </div>
                </nav>
                {currentProgramName && (
                    <div className="current-program-display" style={{ marginLeft: '20px' }}>
                        <Icon name="podcasts" />
                        <span>{currentProgramName}</span>
                    </div>
                )}
                <div className="header-info">
                    <div className={`broadcast-status ${isBroadcasting ? 'on-air' : 'off-air'}`}>
                        <Icon name="sensors" />
                        <span>{isBroadcasting ? 'ON AIR' : 'OFF AIR'}</span>
                    </div>
                    <button 
                        onClick={refreshLocation} 
                        className="location-refresh-btn" 
                        title={isApiKeyMissing ? "API Key não configurada" : "Atualizar localização"}
                        disabled={isApiKeyMissing}
                    >
                        <Icon name="refresh"/>
                    </button>
                    <div className="location-time-block">
                        <span className="location-info">{location} {weather}</span>
                        <span className="date-time-info">{formattedDate} {formattedTime}</span>
                    </div>
                </div>
            </div>
        </header>
    );
};
