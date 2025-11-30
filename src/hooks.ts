
// src/hooks.ts
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SchedulerEvent, LibraryTree, PlaylistItem, CarregarPlaylistEvent, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent, TocarTeaserSalvoEvent, BlocoComercialEvent, MusicSubcategories, FileNode, BlocoComercialInteligenteEvent, TocarStreamAgendadoEvent } from './types';
import { findNodeByPath, flattenFolder, formatDuration, normPath, VIGNETTE_CATEGORIES, getLocalDateString } from './utils';

// --- SCHEDULER ENGINE ---
const getAllRunsForDay = (event: SchedulerEvent, date: Date): Date[] => {
    const runs: Date[] = [];
    if (!event.enabled) {
        return runs;
    }

    // Lógica para data de término
    if (event.endDate) {
        const [y, m, d] = event.endDate.split('-').map(Number);
        const endDate = new Date(y, m - 1, d);
        endDate.setHours(23, 59, 59, 999); // Final do dia
        if (date > endDate) {
            return runs; // Evento expirou
        }
    }

    // Lógica para data específica (ignora dias da semana)
    if (event.runDate) {
        const [y, m, d] = event.runDate.split('-').map(Number);
        const eventDate = new Date(y, m - 1, d);
        if (date.getFullYear() !== eventDate.getFullYear() || date.getMonth() !== eventDate.getMonth() || date.getDate() !== eventDate.getDate()) {
            return runs; // Não é o dia deste evento
        }
    } else {
        // Lógica normal de dias da semana
        if (!event.days.includes(date.getDay())) {
            return runs;
        }
    }


    const [eventHour, eventMinute] = event.time.split(':').map(Number);
    const eventStartTimeOnDate = new Date(date);
    eventStartTimeOnDate.setHours(eventHour, eventMinute, 0, 0);

    // For non-repeating events, it's simple.
    if (!event.repeatInterval || event.repeatInterval <= 0) {
        runs.push(eventStartTimeOnDate);
        return runs;
    }

    // For repeating events...
    const [endH, endM] = (event.repeatUntil || '23:59').split(':').map(Number);
    const endTimeOnDate = new Date(date);
    endTimeOnDate.setHours(endH, endM, 0, 0);
    const interval = event.repeatInterval;

    let currentTime;
    
    const yesterday = new Date(date);
    yesterday.setDate(date.getDate() - 1);
    const wasActiveYesterday = !event.strictTime && (event.runDate ? false : event.days.includes(yesterday.getDay()));


    if (wasActiveYesterday) {
        // This block will only be entered for non-strict, continuation events.
        const startMinutesAnchor = eventHour * 60 + eventMinute;
        const minuteOffset = startMinutesAnchor % interval;
        
        currentTime = new Date(date);
        currentTime.setHours(0, minuteOffset, 0, 0);

        // Ensure the first calculated time is on the correct day (handles offsets that might start at 23:xx on the previous day)
        while (currentTime.getDate() < date.getDate()) {
            currentTime.setMinutes(currentTime.getMinutes() + interval);
        }
    } else {
        // This block will be entered for ALL strict events, and for non-strict events on their first day.
        currentTime = new Date(eventStartTimeOnDate);
    }
    
    // The loop logic remains identical.
    while (currentTime.getTime() <= endTimeOnDate.getTime()) {
        if (currentTime.getTime() >= eventStartTimeOnDate.getTime() || wasActiveYesterday) {
             runs.push(new Date(currentTime));
        }
        currentTime.setMinutes(currentTime.getMinutes() + interval);
    }

    return runs;
};


export const useScheduler = ({
    events,
    libraryTree,
    playlist,
    setPlaylist,
    currentTrackIndex,
    isPlaying,
    handleStop,
    handleNextTrack, // ADDED
    setAutoPlay,
    setCurrentTrackIndex,
    schedulerLastRan,
    setSchedulerLastRan,
}: {
    events: SchedulerEvent[];
    libraryTree: LibraryTree;
    playlist: PlaylistItem[];
    setPlaylist: React.Dispatch<React.SetStateAction<PlaylistItem[]>>;
    currentTrackIndex: number;
    isPlaying: boolean;
    handleStop: () => void;
    handleNextTrack: (isManualSkip: boolean) => Promise<void>; // ADDED
    setAutoPlay: React.Dispatch<React.SetStateAction<boolean>>;
    setCurrentTrackIndex: React.Dispatch<React.SetStateAction<number>>;
    schedulerLastRan: Record<string, number>;
    setSchedulerLastRan: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}) => {
    const [upcomingEventInfo, setUpcomingEventInfo] = useState<{ event: SchedulerEvent; nextRunTime: Date } | null>(null);
    const lastTickTimestampRef = useRef<number>(Date.now());

    const findNextUpcomingEvent = useCallback((now: Date) => {
        let closestEvent: SchedulerEvent | null = null;
        let closestRunTime: Date | null = null;

        for (const event of events) {
            if (!event.enabled) continue;
            for (let i = 0; i < 7; i++) {
                const dateToCheck = new Date(now);
                dateToCheck.setDate(now.getDate() + i);
                
                const runsToday = getAllRunsForDay(event, dateToCheck);
                const futureRuns = runsToday.filter(run => run > now);

                if(futureRuns.length > 0) {
                    const nextRunForThisEvent = futureRuns.sort((a,b) => a.getTime() - b.getTime())[0];
                    if (!closestRunTime || nextRunForThisEvent < closestRunTime) {
                        closestRunTime = nextRunForThisEvent;
                        closestEvent = event;
                    }
                    break; 
                }
            }
        }
        
        const nextEventInfo = closestEvent && closestRunTime ? { event: closestEvent, nextRunTime: closestRunTime } : null;

        setUpcomingEventInfo(prev => {
            if (nextEventInfo?.event.id === prev?.event.id && nextEventInfo?.nextRunTime.getTime() === prev?.nextRunTime.getTime()) {
                return prev;
            }
            return nextEventInfo;
        });
    }, [events]);
    
    const createEventItems = useCallback(async (e: SchedulerEvent, triggerTime: Date): Promise<PlaylistItem[]> => {
        let items: PlaylistItem[] = [];
        
        if (e.action === 'carregar_playlist' || e.action === 'tocar_teaser_salvo') {
            const eventData = e as CarregarPlaylistEvent | TocarTeaserSalvoEvent;
            let name = 'Placeholder';
            if (e.action === 'carregar_playlist') name = `Carregar Playlist: ${(eventData as CarregarPlaylistEvent).playlistName}`;
            if (e.action === 'tocar_teaser_salvo') name = `Tocar Teaser: ${(eventData as TocarTeaserSalvoEvent).teaserName}`;

            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`, name: name, duration: 0, formattedDuration: '00:00',
                path: `event_placeholder_${e.id}`, type: 'event_placeholder', event: e, runTime: triggerTime, transient: true,
                isOffline: false, // Explicitly Online
            });
        } else if (e.action === 'bloco_comercial') {
            const eventData = e as BlocoComercialEvent;
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`,
                name: `[BLOCO COMERCIAL] ${eventData.playlistName}`,
                duration: 0, formattedDuration: '00:00', path: `event_placeholder_${e.id}`,
                type: 'bloco_comercial_placeholder', event: e, runTime: triggerTime, transient: true,
                isOffline: false, // Explicitly Online
            });
        } else if (e.action === 'bloco_comercial_inteligente') {
            const eventData = e as BlocoComercialInteligenteEvent;
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`,
                name: `[BLOCO COMERCIAL INTELIGENTE] (${eventData.spotCount} spots)`,
                duration: 0,
                formattedDuration: '00:00',
                path: `event_placeholder_${e.id}`,
                type: 'bloco_comercial_placeholder',
                event: e,
                runTime: triggerTime,
                transient: true,
                isOffline: false, // Explicitly Online
            });
        } else if (e.action === 'musica_aleatoria') {
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`,
                name: `[EVENTO] ${e.name}`,
                duration: 0,
                formattedDuration: '00:00',
                path: `event_placeholder_${e.id}`,
                type: 'event_placeholder',
                event: e,
                runTime: triggerTime,
                transient: true,
                isOffline: false, // Explicitly Online
            });
        } else if (e.action === 'tocar_audio_selecionado') {
             items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`,
                name: `[EVENTO] ${e.name}`,
                duration: 0,
                formattedDuration: '00:00',
                path: `event_placeholder_${e.id}`,
                type: 'event_placeholder',
                event: e,
                runTime: triggerTime,
                transient: true,
                isOffline: false, // Explicitly Online
            });
        } else if (e.action === 'hora_certa' || e.action === 'temperatura' || e.action === 'voz_brasil' || e.action === 'tocar_stream_agendado') {
            let name = '[EVENTO]';
            if (e.action === 'hora_certa') name = '[HORA CERTA]';
            if (e.action === 'temperatura') name = '[TEMPERATURA]';
            if (e.action === 'voz_brasil') name = '[VOZ DO BRASIL]';
            if (e.action === 'tocar_stream_agendado') name = `[STREAM] ${(e as TocarStreamAgendadoEvent).streamName}`;
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`, name: name, duration: 0,
                formattedDuration: '00:00', path: `event_placeholder_${e.id}`, type: 'event_placeholder', event: e, runTime: triggerTime,
                transient: true,
                isOffline: false, // Explicitly Online
            });
        }
        return items;
    }, []);
    
    const handleTriggerEventsBatch = useCallback(async (eventRuns: {event: SchedulerEvent, runTime: Date}[]) => {
        console.log(`[Scheduler] Triggering batch of ${eventRuns.length} events.`);
    
        const allActionItems = (await Promise.all(
            eventRuns.map(run => createEventItems(run.event, run.runTime))
        )).flat();
        
        if (allActionItems.length === 0) return;
        
        // Check if any of the events require immediate interruption (e.g., Voz do Brasil, Hora Certa)
        const shouldInterrupt = eventRuns.some(run => run.event.behavior === 'interrupt');

        setPlaylist(prev => {
            const newPlaylist = [...prev];
            
            // Insert IMMEDIATELY after the current track to ensure it plays next.
            const insertIndex = currentTrackIndex === -1 ? 0 : currentTrackIndex + 1;
            
            newPlaylist.splice(insertIndex, 0, ...allActionItems);
            return newPlaylist;
        });
    
        // If the player is stopped, start playing the newly added event.
        if (currentTrackIndex === -1 && allActionItems.length > 0) {
            setCurrentTrackIndex(0);
            setAutoPlay(true);
        } 
        // If we need to interrupt, force skip to the next track (which we just inserted)
        else if (shouldInterrupt && isPlaying) {
            console.log("[Scheduler] Interrupção imediata detectada (Voz do Brasil/Hora Certa). Cortando música atual.");
            
            // Pequeno delay para garantir que o estado da playlist atualizou
            setTimeout(() => {
                handleNextTrack(true);
            }, 50);
        }
        
    }, [createEventItems, currentTrackIndex, setPlaylist, setCurrentTrackIndex, setAutoPlay, isPlaying, handleNextTrack]);


    useEffect(() => {
        const schedulerTick = () => {
            const now = new Date();
            const lastTickTime = lastTickTimestampRef.current;
            lastTickTimestampRef.current = now.getTime();
    
            findNextUpcomingEvent(now);
    
            const dueRunsToExecute: { event: SchedulerEvent; runTime: Date; originalIndex: number }[] = [];
            
            events.forEach((event, index) => {
                if (!event.enabled) return;
                
                // Get all possible runs for today
                const allPossibleRuns = getAllRunsForDay(event, now);
    
                // Find runs that should have triggered between the last tick and now.
                // This is a stable way to prevent both missed and premature triggers.
                const triggeredRuns = allPossibleRuns.filter(run => {
                    const runTime = run.getTime();
                    return runTime > lastTickTime && runTime <= now.getTime();
                });
    
                if (triggeredRuns.length > 0) {
                    // If multiple runs were missed (e.g., computer was asleep), trigger only the most recent one.
                    const mostRecentDueRun = triggeredRuns.sort((a, b) => b.getTime() - a.getTime())[0];
                    dueRunsToExecute.push({ event, runTime: mostRecentDueRun, originalIndex: index });
                }
            });
    
            if (dueRunsToExecute.length > 0) {
                // Sort by time, then by original order to maintain consistency
                const sortedRuns = dueRunsToExecute.sort((a, b) => {
                    const timeDiff = a.runTime.getTime() - b.runTime.getTime();
                    if (timeDiff !== 0) return timeDiff;
                    return a.originalIndex - b.originalIndex;
                });
                
                handleTriggerEventsBatch(sortedRuns);
            }
        };
    
        const intervalId = setInterval(schedulerTick, 1000);
    
        return () => clearInterval(intervalId);
    }, [events, findNextUpcomingEvent, handleTriggerEventsBatch]);

    return { upcomingEventInfo };
};

export const useHeaderInfo = ({ openWeatherApiKey, manualLocation }: { openWeatherApiKey: string, manualLocation?: string }) => {
    const isApiKeyMissing = !openWeatherApiKey;

    const [location, setLocation] = useState(() =>
        isApiKeyMissing ? 'API Key necessária. Configure em Opções.' : 'Buscando local...'
    );
    const [weather, setWeather] = useState('');
    const [time, setTime] = useState(new Date());

    // REF PARA RASTREAR LOCALIZAÇÃO MANUAL E PREVENIR SOBRESCRITA
    // Mantém o valor mais recente da localização manual para acesso dentro de callbacks assíncronos
    const manualLocationRef = useRef(manualLocation);

    useEffect(() => {
        manualLocationRef.current = manualLocation;
    }, [manualLocation]);

    useEffect(() => {
        const timerId = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timerId);
    }, []);

    const fetchWeatherAndLocation = useCallback(async (query: string | { lat: number, lon: number }) => {
        if (!openWeatherApiKey) return;

        setLocation('Buscando dados...');
        setWeather('');
        
        try {
            let url = '';
            
            if (typeof query === 'string') {
                // Busca por cidade (Manual)
                url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(query)}&appid=${openWeatherApiKey}&units=metric&lang=pt_br`;
            } else {
                // Busca por coordenadas (Automático)
                url = `https://api.openweathermap.org/data/2.5/weather?lat=${query.lat}&lon=${query.lon}&appid=${openWeatherApiKey}&units=metric&lang=pt_br`;
            }

            const response = await fetch(url);

            if (!response.ok) {
                if (response.status === 401) {
                    throw new Error('Chave de API OpenWeatherMap inválida');
                }
                if (response.status === 404) {
                    throw new Error('Cidade não encontrada');
                }
                throw new Error(`Erro de comunicação: ${response.statusText}`);
            }

            const data = await response.json();
            
            // VERIFICAÇÃO DE PRIORIDADE FINAL
            // Se estávamos fazendo uma busca automática (coord), mas nesse meio tempo
            // uma localização manual foi carregada/definida, ignoramos o resultado automático.
            if (typeof query !== 'string' && manualLocationRef.current && manualLocationRef.current.trim() !== '') {
                console.log("[Location] Busca automática ignorada pois localização manual está ativa.");
                return;
            }
            
            if (data && data.name && data.main && typeof data.main.temp === 'number') {
                setLocation(data.name);
                setWeather(`${Math.round(data.main.temp)}°C`);
            } else {
                throw new Error('Resposta de clima inválida');
            }
        } catch (error) {
            console.error("Erro ao buscar informações de clima:", error);
            
            // Se falhar e tiver manual, não mostra erro genérico se possível
            if (typeof query !== 'string' && manualLocationRef.current) return;

            const message = error instanceof Error ? error.message : 'Erro de comunicação';
            setLocation(message);
            setWeather('');
        }
    }, [openWeatherApiKey]);

    const fetchLocationByIP = useCallback(async () => {
        // CHECAGEM DE PRIORIDADE INICIAL
        if (manualLocationRef.current && manualLocationRef.current.trim() !== '') {
            return;
        }

        setLocation('Buscando por IP...');
        try {
            const response = await fetch('https://get.geojs.io/v1/ip/geo.json');
            if (!response.ok) {
                throw new Error('Falha ao buscar geolocalização por IP.');
            }
            const data = await response.json();

            // CHECAGEM DE PRIORIDADE PÓS-FETCH (Pode ter mudado enquanto baixava)
            if (manualLocationRef.current && manualLocationRef.current.trim() !== '') {
                return;
            }

            if (data.latitude && data.longitude) {
                await fetchWeatherAndLocation({ lat: parseFloat(data.latitude), lon: parseFloat(data.longitude) });
            } else {
                throw new Error('Resposta de geolocalização por IP inválida.');
            }
        } catch (error) {
            if (manualLocationRef.current) return; // Ignora erro se manual já assumiu

            console.error("Erro ao buscar localização por IP:", error);
            setLocation("Localização indisponível");
            setWeather('');
        }
    }, [fetchWeatherAndLocation]);

    const refreshLocation = useCallback(() => {
        if (isApiKeyMissing) {
            setLocation('API Key OpenWeatherMap necessária.');
            setWeather('');
            return;
        }

        // PRIORIDADE 1: Localização Manual
        // Se existir, usamos ela e ignoramos o resto.
        if (manualLocation && manualLocation.trim()) {
            fetchWeatherAndLocation(manualLocation);
            return;
        }

        // PRIORIDADE 2: Geolocalização do Navegador
        setLocation('Buscando local...');
        setWeather('');

        if (!navigator.geolocation) {
            console.warn("Geolocation not supported, falling back to IP lookup.");
            fetchLocationByIP();
            return;
        }

        const options = {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0,
        };

        navigator.geolocation.getCurrentPosition(
            (position) => {
                // Checa se manual foi setado durante a espera do GPS
                if (manualLocationRef.current) return;
                fetchWeatherAndLocation({ lat: position.coords.latitude, lon: position.coords.longitude });
            },
            (error) => {
                 if (manualLocationRef.current) return;
                 console.warn(`Geolocation failed with code ${error.code}, message: "${error.message}". Falling back to IP lookup.`);
                 fetchLocationByIP();
            },
            options
        );
    }, [isApiKeyMissing, fetchWeatherAndLocation, fetchLocationByIP, manualLocation]);

    useEffect(() => {
        refreshLocation();
    }, [openWeatherApiKey, refreshLocation, manualLocation]); // manualLocation como dependência garante atualização quando carrega do DB
    
    const formattedDate = time.toLocaleDateString('pt-BR');
    const formattedTime = time.toLocaleTimeString('pt-BR');

    return { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation };
};
