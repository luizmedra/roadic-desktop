// FIX: Import React to bring React.Dispatch and other types into scope.
import React, { useState, useEffect, useCallback } from 'react';
import { SchedulerEvent, LibraryTree, PlaylistItem, CarregarPlaylistEvent, MusicaAleatoriaEvent, TocarAudioSelecionadoEvent, TocarTeaserSalvoEvent, BlocoComercialEvent, MusicSubcategories, FileNode, BlocoComercialInteligenteEvent } from './types';
import { findNodeByPath, flattenFolder, getAudioDuration, formatDuration, normPath, VIGNETTE_CATEGORIES } from './utils';

// --- SCHEDULER ENGINE ---
const getAllRunsForDay = (event: SchedulerEvent, date: Date): Date[] => {
    const runs: Date[] = [];
    if (!event.enabled || !event.days.includes(date.getDay())) {
        return runs;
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
    // Only consider continuation if the event is NOT strictTime
    const wasActiveYesterday = !event.strictTime && event.days.includes(yesterday.getDay());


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
    setAutoPlay: React.Dispatch<React.SetStateAction<boolean>>;
    setCurrentTrackIndex: React.Dispatch<React.SetStateAction<number>>;
    schedulerLastRan: Record<string, number>;
    setSchedulerLastRan: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}) => {
    const [upcomingEventInfo, setUpcomingEventInfo] = useState<{ event: SchedulerEvent; nextRunTime: Date } | null>(null);

    const findCategoryForPath = useCallback((path: string): string | null => {
        const normalizedPath = normPath(path);
        for (const [category, rootNodes] of Object.entries(libraryTree)) {
            const nodesToCheck: FileNode[] = Array.isArray(rootNodes) ? rootNodes : Object.values(rootNodes as MusicSubcategories).flat();
            for (const rootNode of nodesToCheck) {
                if (normalizedPath.startsWith(normPath(rootNode.path))) {
                    return category;
                }
            }
        }
        return null;
    }, [libraryTree]);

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
            });
        } else if (e.action === 'bloco_comercial') {
            const eventData = e as BlocoComercialEvent;
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`,
                name: `[BLOCO COMERCIAL] ${eventData.playlistName}`,
                duration: 0, formattedDuration: '00:00', path: `event_placeholder_${e.id}`,
                type: 'bloco_comercial_placeholder', event: e, runTime: triggerTime, transient: true,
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
            });
        } else if (e.action === 'hora_certa' || e.action === 'temperatura' || e.action === 'voz_brasil') {
            let name = '[EVENTO]';
            if (e.action === 'hora_certa') name = '[HORA CERTA]';
            if (e.action === 'temperatura') name = '[TEMPERATURA]';
            if (e.action === 'voz_brasil') name = '[VOZ DO BRASIL]';
            items.push({
                id: `evt_placeholder_${e.id}_${triggerTime.getTime()}`, name: name, duration: 0,
                formattedDuration: '00:00', path: `event_placeholder_${e.id}`, type: 'event_placeholder', event: e, runTime: triggerTime,
                transient: true,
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
    
        const batchBehavior = eventRuns.some(run => run.event.behavior === 'interrupt') ? 'interrupt' : 'wait';
        
        if (batchBehavior === 'interrupt') {
            if (isPlaying) handleStop();
    
            const isInterruptAndClear = eventRuns.some(run => 
                run.event.action === 'carregar_playlist' && 
                (run.event as CarregarPlaylistEvent).loadBehavior === 'clear'
            );
            
            setPlaylist(prev => {
                const newPlaylist = isInterruptAndClear 
                    ? allActionItems 
                    : [...allActionItems, ...prev]; 
                return newPlaylist;
            });
            
            setCurrentTrackIndex(0);
            setAutoPlay(true);
            return;
        }
        
        // --- From here on, it's 'wait' behavior ---
        
        setPlaylist(prev => {
            const newPlaylist = [...prev];
            
            // Find the last index of a pending event placeholder or a transient item that hasn't been played yet.
            let lastPendingEventIndex = -1;
            for (let i = newPlaylist.length - 1; i > currentTrackIndex; i--) {
                const item = newPlaylist[i];
                if (item.type === 'event_placeholder' || item.type === 'bloco_comercial_placeholder' || item.transient) {
                    lastPendingEventIndex = i;
                    break;
                }
            }
            
            // If we found a pending event, insert after it. Otherwise, insert after the current track.
            const insertIndex = lastPendingEventIndex > -1
                ? lastPendingEventIndex + 1
                : (currentTrackIndex === -1 ? 0 : currentTrackIndex + 1);
            
            newPlaylist.splice(insertIndex, 0, ...allActionItems);
            return newPlaylist;
        });
    
        if (currentTrackIndex === -1 && allActionItems.length > 0) {
            setCurrentTrackIndex(0);
            setAutoPlay(true);
        }
        
    }, [createEventItems, isPlaying, currentTrackIndex, handleStop, setPlaylist, setCurrentTrackIndex, setAutoPlay]);


    useEffect(() => {
        const schedulerTick = () => {
            const now = new Date();
    
            findNextUpcomingEvent(now);
    
            const dueRuns: { event: SchedulerEvent; runTime: Date; originalIndex: number }[] = [];
            const latestRunsToMark = new Map<string, number>();

            events.forEach((event, index) => {
                if (!event.enabled) return;

                // Check today and yesterday to handle missed events after restart
                for (let i = 0; i >= -1; i--) {
                    const dateToCheck = new Date(now);
                    dateToCheck.setDate(now.getDate() + i);
                    
                    const runsForDay = getAllRunsForDay(event, dateToCheck);
                    const lastRunMinute = schedulerLastRan[event.id];

                    for (const run of runsForDay) {
                        if (run <= now) {
                            const runMinuteFloored = Math.floor(run.getTime() / 60000);
                            if (!lastRunMinute || lastRunMinute < runMinuteFloored) {
                                // This is a due, un-run event.
                                
                                // Always mark it to prevent re-triggering. Find the latest one.
                                const existingMark = latestRunsToMark.get(event.id);
                                if (!existingMark || existingMark < runMinuteFloored) {
                                    latestRunsToMark.set(event.id, runMinuteFloored);
                                }

                                // Only execute if it's recent (e.g., within the last 5 minutes)
                                const minutesAgo = (now.getTime() - run.getTime()) / 60000;
                                if (minutesAgo < 5) {
                                    dueRuns.push({ event, runTime: run, originalIndex: index });
                                } else {
                                    console.log(`[Scheduler] Skipping stale event: "${event.name}" scheduled for ${run.toLocaleTimeString()}`);
                                }
                            }
                        }
                    }
                }
            });

            // Update the last run time for all due events (both executed and skipped)
            if (latestRunsToMark.size > 0) {
                setSchedulerLastRan(prev => {
                    const updated = { ...prev };
                    for (const [id, minute] of latestRunsToMark.entries()) {
                        if (!updated[id] || updated[id] < minute) {
                            updated[id] = minute;
                        }
                    }
                    return updated;
                });
            }

            // Execute only the recent due runs
            if (dueRuns.length > 0) {
                const sortedRuns = dueRuns.sort((a, b) => {
                    const timeDiff = a.runTime.getTime() - b.runTime.getTime();
                    if (timeDiff !== 0) return timeDiff;
                    return a.originalIndex - b.originalIndex;
                });
                
                handleTriggerEventsBatch(sortedRuns);
            }
        };
    
        const intervalId = setInterval(schedulerTick, 1000);
        schedulerTick(); // Initial run
    
        return () => clearInterval(intervalId);
    }, [events, findNextUpcomingEvent, handleTriggerEventsBatch, schedulerLastRan, setSchedulerLastRan]);

    return { upcomingEventInfo };
};

export const useHeaderInfo = ({ openWeatherApiKey }: { openWeatherApiKey: string }) => {
    const isApiKeyMissing = !openWeatherApiKey;

    const [location, setLocation] = useState(() =>
        isApiKeyMissing ? 'API Key necessária. Configure em Opções.' : 'Buscando local...'
    );
    const [weather, setWeather] = useState('');
    const [time, setTime] = useState(new Date());

    useEffect(() => {
        const timerId = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(timerId);
    }, []);

    const fetchWeatherAndLocation = useCallback(async (latitude: number, longitude: number) => {
        if (!openWeatherApiKey) return;

        setLocation('Buscando dados...');
        setWeather('');
        
        try {
            const url = `https://api.openweathermap.org/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${openWeatherApiKey}&units=metric&lang=pt_br`;
            const response = await fetch(url);

            if (!response.ok) {
                if (response.status === 401) {
                    throw new Error('Chave de API OpenWeatherMap inválida');
                }
                throw new Error(`Erro de comunicação: ${response.statusText}`);
            }

            const data = await response.json();
            
            if (data && data.name && data.main && typeof data.main.temp === 'number') {
                setLocation(data.name);
                setWeather(`${Math.round(data.main.temp)}°C`);
            } else {
                throw new Error('Resposta de clima inválida');
            }
        } catch (error) {
            console.error("Erro ao buscar informações de clima:", error);
            const message = error instanceof Error ? error.message : 'Erro de comunicação';
            setLocation(message);
            setWeather('');
        }
    }, [openWeatherApiKey]);

    const fetchLocationByIP = useCallback(async () => {
        setLocation('Buscando por IP...');
        try {
            const response = await fetch('https://get.geojs.io/v1/ip/geo.json');
            if (!response.ok) {
                throw new Error('Falha ao buscar geolocalização por IP.');
            }
            const data = await response.json();

            if (data.latitude && data.longitude) {
                await fetchWeatherAndLocation(parseFloat(data.latitude), parseFloat(data.longitude));
            } else {
                throw new Error('Resposta de geolocalização por IP inválida.');
            }
        } catch (error) {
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
                fetchWeatherAndLocation(position.coords.latitude, position.coords.longitude);
            },
            (error) => {
                 console.warn(`Geolocation failed with code ${error.code}, message: "${error.message}". Falling back to IP lookup.`);
                 fetchLocationByIP();
            },
            options
        );
    }, [isApiKeyMissing, fetchWeatherAndLocation, fetchLocationByIP]);

    useEffect(() => {
        refreshLocation();
    }, [openWeatherApiKey, refreshLocation]);
    
    const formattedDate = time.toLocaleDateString('pt-BR');
    const formattedTime = time.toLocaleTimeString('pt-BR');

    return { isApiKeyMissing, location, weather, formattedDate, formattedTime, time, refreshLocation };