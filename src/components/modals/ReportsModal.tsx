import React, { useState, useEffect, useCallback } from 'react';
import { CommercialContract, PlaybackLogEntry, ReportType } from '../../types';
import * as db from '../../db';
import { Icon } from '../Icon';
import { formatDuration } from '../../utils';

interface ArtistReportItem {
    artist: string;
    count: number;
}
interface TrackReportItem {
    name: string;
    artist: string | null;
    path: string;
    count: number;
}
interface CommercialReportItem {
    name: string;
    count: number;
    path: string;
}
interface GenreArtistReportItem {
    genre: string;
    totalPlays: number;
    artists: { artist: string, count: number }[];
}


const getLocalDateString = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export const ReportsModal = ({
    isOpen,
    onClose,
    commercialContracts,
}: {
    isOpen: boolean;
    onClose: () => void;
    commercialContracts: CommercialContract[];
}) => {
    const [reportData, setReportData] = useState<any[]>([]);
    const [reportType, setReportType] = useState<ReportType>('topTracks');
    const [startDate, setStartDate] = useState(() => getLocalDateString(new Date()));
    const [endDate, setEndDate] = useState(() => getLocalDateString(new Date()));
    const [isLoading, setIsLoading] = useState(false);
    const [reportGenerated, setReportGenerated] = useState(false);

    const uniqueSpots = React.useMemo(() => {
        const spotMap = new Map<string, { name: string, path: string }>();
        commercialContracts.forEach(contract => {
            if (contract.spotPath && !spotMap.has(contract.spotPath)) {
                spotMap.set(contract.spotPath, { name: contract.spotName, path: contract.spotPath });
            }
        });
        return Array.from(spotMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [commercialContracts]);

    const [selectedSpotPath, setSelectedSpotPath] = useState<string>('');
    const isDateRangeValid = new Date(startDate) <= new Date(endDate);

    const isValidMusic = (log: PlaybackLogEntry) => {
        if (log.type !== 'music') return false;

        // Strong indicator from cartwall logger or other sources
        if (log.category && log.category.toLowerCase() === 'spots comerciais') return false;

        if (!log.name || !log.name.trim()) return false;

        // Check for non-music patterns in the name, removing common delimiters
        const patternMatchName = log.name.replace(/[\[\]#\(\)\{\}]/g, '').trim().toUpperCase();
        const nonMusicPrefixes = [
            'SPOT', 'COMERCIAL', 'PATROCINIO', 'APOIO',
            'VINHETA', 'JINGLE', 'TEASER', 'CHAMADA', 'TRILHA', 'PASSAGEM', 'ABERTURA', 'ENCERRAMENTO',
            'EVENTO', 'HORA CERTA', 'TEMPERATURA'
        ];

        if (nonMusicPrefixes.some(prefix => patternMatchName.startsWith(prefix))) {
            return false;
        }

        return true;
    };


    const fetchAndProcessLogs = useCallback(async () => {
        if (!isDateRangeValid) return;
        setIsLoading(true);
        setReportGenerated(true);
        try {
            const [startY, startM, startD] = startDate.split('-').map(Number);
            const start = new Date(startY, startM - 1, startD, 0, 0, 0, 0);

            const [endY, endM, endD] = endDate.split('-').map(Number);
            const end = new Date(endY, endM - 1, endD, 23, 59, 59, 999);

            const fetchedLogs = (await db.getLogsInRange(start, end)) || [];

            if (reportType === 'proofOfPerformance') {
                if (selectedSpotPath) {
                    const spotLog = fetchedLogs
                        .filter(log => log.path === selectedSpotPath)
                        .sort((a, b) => a.timestamp - b.timestamp);
                    setReportData(spotLog);
                } else {
                    setReportData([]);
                }
            } else if (reportType === 'topArtists') {
                const artistMap = new Map<string, number>();
                fetchedLogs.forEach(log => {
                    if (
                        isValidMusic(log) && 
                        log.artist && 
                        log.artist.trim() && 
                        log.artist.trim() !== '-' && 
                        !/^\d+$/.test(log.artist.trim()) // Exclude purely numeric artists
                    ) {
                        const artists = log.artist.split(/[\/,&]/).map(a => a.trim()).filter(Boolean);
                        artists.forEach(artist => {
                            artistMap.set(artist, (artistMap.get(artist) || 0) + 1);
                        });
                    }
                });
                const sortedArtists: ArtistReportItem[] = Array.from(artistMap.entries())
                    .map(([artist, count]) => ({ artist, count }))
                    .sort((a, b) => b.count - a.count);
                setReportData(sortedArtists);

            } else if (reportType === 'topTracks') {
                const trackMap = new Map<string, TrackReportItem>();
                fetchedLogs.forEach(log => {
                    if (isValidMusic(log)) {
                        const key = log.path;
                        const existing = trackMap.get(key);
                        if (existing) {
                            existing.count += 1;
                        } else {
                            trackMap.set(key, { name: log.name, artist: log.artist, path: log.path, count: 1 });
                        }
                    }
                });
                const sortedTracks: TrackReportItem[] = Array.from(trackMap.values())
                    .sort((a, b) => b.count - a.count);
                setReportData(sortedTracks);
            } else if (reportType === 'topCommercials') {
                const commercialMap = new Map<string, CommercialReportItem>();
                fetchedLogs.forEach(log => {
                    const isCommercialFromPlaylist = log.type === 'commercial';
                    const isCommercialFromCartwall = log.type === 'cartwall' && log.category === 'Spots Comerciais';
                    if (isCommercialFromPlaylist || isCommercialFromCartwall) {
                        const key = log.path;
                        const existing = commercialMap.get(key);
                        if (existing) {
                            existing.count += 1;
                        } else {
                            commercialMap.set(key, { name: log.name, path: log.path, count: 1 });
                        }
                    }
                });
                const sortedCommercials: CommercialReportItem[] = Array.from(commercialMap.values())
                    .sort((a, b) => b.count - a.count);
                setReportData(sortedCommercials);
            } else if (reportType === 'genreArtistRotation') {
                const genreMap = new Map<string, Map<string, number>>();
                fetchedLogs.forEach(log => {
                    if (isValidMusic(log) && log.genre && log.artist) {
                        const genre = log.genre;
                        const artists = log.artist.split(/[\/,&]/).map(a => a.trim()).filter(Boolean);
                        if (!genreMap.has(genre)) {
                            genreMap.set(genre, new Map<string, number>());
                        }
                        const artistMap = genreMap.get(genre)!;
                        artists.forEach(artist => {
                            artistMap.set(artist, (artistMap.get(artist) || 0) + 1);
                        });
                    }
                });
                const processedData: GenreArtistReportItem[] = Array.from(genreMap.entries()).map(([genre, artistMap]) => {
                    const artists = Array.from(artistMap.entries())
                        .map(([artist, count]) => ({ artist, count }))
                        .sort((a, b) => b.count - a.count);
                    const totalPlays = artists.reduce((sum, artist) => sum + artist.count, 0);
                    return { genre, totalPlays, artists };
                }).sort((a, b) => b.totalPlays - a.totalPlays);
                setReportData(processedData);
            } else if (reportType === 'ecad') {
                const ecadData = fetchedLogs
                    .filter(isValidMusic)
                    .map(log => {
                        let title = log.name;
                        let performer = log.artist || 'Não identificado';
            
                        if (log.artist && log.name.toLowerCase().startsWith(log.artist.toLowerCase() + ' - ')) {
                            title = log.name.substring(log.artist.length + 3).trim();
                        }
                        
                        return {
                            ...log,
                            title,
                            performer
                        };
                    })
                    .sort((a, b) => a.timestamp - b.timestamp);
                setReportData(ecadData);
            } else {
                setReportData(fetchedLogs.sort((a, b) => b.timestamp - a.timestamp));
            }

        } catch (error) {
            console.error("Failed to fetch logs:", error);
            setReportData([]);
        } finally {
            setIsLoading(false);
        }
    }, [startDate, endDate, reportType, isDateRangeValid, selectedSpotPath]);

    useEffect(() => {
        if (isOpen) {
            setReportGenerated(false);
            setReportData([]);
            const today = getLocalDateString(new Date());
            setStartDate(today);
            setEndDate(today);
            setReportType('topTracks');
            setSelectedSpotPath('');
        }
    }, [isOpen]);

    const handlePrint = () => window.print();

    const exportToCsv = () => {
        if (reportData.length === 0) return;
        let headers: string[] = [];
        let rows: (string|number)[][] = [];
        let filename = `relatorio_roadic_${startDate}_${endDate}.csv`;

        const escapeCsv = (str: string | null | undefined) => {
            if (str === null || str === undefined) return '""';
            return `"${String(str).replace(/"/g, '""')}"`;
        }

        if (reportType === 'topArtists') {
            headers = ['#', 'Artista', 'Execuções'];
            rows = (reportData as ArtistReportItem[]).map((item, index) => [
                index + 1,
                escapeCsv(item.artist),
                item.count
            ]);
            filename = `artistas_mais_tocados_${startDate}_${endDate}.csv`;
        } else if (reportType === 'topTracks') {
            headers = ['#', 'Música', 'Artista', 'Execuções'];
            rows = (reportData as TrackReportItem[]).map((item, index) => [
                index + 1,
                escapeCsv(item.name),
                escapeCsv(item.artist || '-'),
                item.count
            ]);
            filename = `musicas_mais_tocadas_${startDate}_${endDate}.csv`;
        } else if (reportType === 'topCommercials') {
            headers = ['#', 'Spot Comercial', 'Execuções'];
            rows = (reportData as CommercialReportItem[]).map((item, index) => [
                index + 1,
                escapeCsv(item.name),
                item.count
            ]);
            filename = `spots_mais_tocados_${startDate}_${endDate}.csv`;
        } else if (reportType === 'proofOfPerformance') {
            headers = ['Data', 'Hora', 'Spot'];
            rows = (reportData as PlaybackLogEntry[]).map(item => [
                new Date(item.timestamp).toLocaleDateString('pt-BR'),
                new Date(item.timestamp).toLocaleTimeString('pt-BR'),
                escapeCsv(item.name),
            ]);
            const spotName = uniqueSpots.find(s => s.path === selectedSpotPath)?.name || 'spot';
            filename = `comprovacao_${spotName.replace(/[^a-z0-9]/gi, '_')}_${startDate}_${endDate}.csv`;
        } else if (reportType === 'genreArtistRotation') {
            headers = ['Gênero', 'Total no Gênero', 'Artista', 'Execuções do Artista'];
            const reportDataTyped = reportData as GenreArtistReportItem[];
            rows = reportDataTyped.flatMap(genreItem => 
                genreItem.artists.map(artistItem => [
                    escapeCsv(genreItem.genre),
                    genreItem.totalPlays,
                    escapeCsv(artistItem.artist),
                    artistItem.count
                ])
            );
            filename = `rotacao_genero_artista_${startDate}_${endDate}.csv`;
        } else if (reportType === 'ecad') {
            headers = ['Data', 'Hora', 'Título da Obra', 'Intérprete', 'Duração'];
            rows = (reportData as (PlaybackLogEntry & { title: string; performer: string })[]).map(item => [
                new Date(item.timestamp).toLocaleDateString('pt-BR'),
                new Date(item.timestamp).toLocaleTimeString('pt-BR'),
                escapeCsv(item.title),
                escapeCsv(item.performer),
                formatDuration(item.duration)
            ]);
            filename = `relatorio_ecad_${startDate}_${endDate}.csv`;
        }


        if (headers.length === 0) return;
        const csvContent = "data:text/csv;charset=utf-8," 
            + headers.join(',') + '\n' 
            + rows.map(e => e.join(',')).join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const renderTable = () => {
        if (!reportGenerated) {
            return <div className="empty-placeholder"><Icon name="insights"/>Gere um relatório para exibir os dados.</div>;
        }
        if (isLoading) {
            return <div className="empty-placeholder"><div className="spinner"></div>Carregando...</div>;
        }
        if (reportType === 'proofOfPerformance' && !selectedSpotPath && uniqueSpots.length > 0) {
            return <div className="empty-placeholder"><Icon name="ads_click"/>Selecione um spot na lista acima e gere o relatório.</div>;
        }
        if (reportData.length === 0) {
            return <div className="empty-placeholder"><Icon name="search_off"/>Nenhum registro encontrado.</div>;
        }

        const ecadDisclaimer = (
            <div style={{ padding: '8px 12px', margin: '0 0 12px 0', backgroundColor: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                <p style={{ margin: 0, fontSize: '12px', lineHeight: '1.5' }}>
                    <Icon name="info" style={{ verticalAlign: 'middle', marginRight: '8px', color: 'var(--accent-blue)' }}/>
                    <strong>Nota:</strong> Este é um relatório auxiliar para o ECAD. Os campos "Compositor" e "ISRC" não são capturados pelo sistema e devem ser preenchidos manualmente. Verifique todas as informações antes de enviar sua declaração oficial.
                </p>
            </div>
        );

        switch (reportType) {
            case 'proofOfPerformance':
                return (
                    <table className="reports-table">
                        <thead><tr><th>Data</th><th>Hora</th><th>Spot</th></tr></thead>
                        <tbody>
                            {(reportData as PlaybackLogEntry[]).map((item) => (
                                <tr key={item.id}>
                                    <td>{new Date(item.timestamp).toLocaleDateString('pt-BR')}</td>
                                    <td>{new Date(item.timestamp).toLocaleTimeString('pt-BR')}</td>
                                    <td className="log-name-cell">{item.name}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'topArtists':
                return (
                    <table className="reports-table">
                        <thead><tr><th>#</th><th>ARTISTA</th><th>EXECUÇÕES</th></tr></thead>
                        <tbody>
                            {(reportData as ArtistReportItem[]).map((item, index) => (
                                <tr key={item.artist + index}><td>{index + 1}</td><td>{item.artist}</td><td>{item.count}</td></tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'topTracks':
                return (
                    <table className="reports-table">
                        <thead><tr><th>#</th><th>MÚSICA</th><th>ARTISTA</th><th>EXECUÇÕES</th></tr></thead>
                        <tbody>
                            {(reportData as TrackReportItem[]).map((item, index) => (
                                <tr key={item.path + index}><td>{index + 1}</td><td className="log-name-cell">{item.name}</td><td>{item.artist || '-'}</td><td>{item.count}</td></tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'topCommercials':
                return (
                    <table className="reports-table">
                        <thead><tr><th>#</th><th>SPOT</th><th>EXECUÇÕES</th></tr></thead>
                        <tbody>
                            {(reportData as CommercialReportItem[]).map((item, index) => (
                                <tr key={item.path + index}><td>{index + 1}</td><td className="log-name-cell">{item.name}</td><td>{item.count}</td></tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'genreArtistRotation':
                const reportDataTyped = reportData as GenreArtistReportItem[];
                return (
                    <table className="reports-table">
                        <thead>
                            <tr>
                                <th>Gênero (Total)</th>
                                <th>Artista</th>
                                <th>Execuções</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reportDataTyped.flatMap(genreItem => 
                                genreItem.artists.map((artistItem, artistIndex) => (
                                    <tr key={`${genreItem.genre}-${artistItem.artist}`}>
                                        {artistIndex === 0 && (
                                            <td rowSpan={genreItem.artists.length} style={{ verticalAlign: 'top', fontWeight: 'bold' }}>
                                                {genreItem.genre} ({genreItem.totalPlays})
                                            </td>
                                        )}
                                        <td>{artistItem.artist}</td>
                                        <td>{artistItem.count}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                );
            case 'ecad':
                return (
                    <>
                        {ecadDisclaimer}
                        <table className="reports-table">
                            <thead><tr><th>Data</th><th>Hora</th><th>Título da Obra</th><th>Intérprete</th><th>Duração</th></tr></thead>
                            <tbody>
                                {(reportData as (PlaybackLogEntry & { title: string; performer: string })[]).map((item) => (
                                    <tr key={item.id}>
                                        <td>{new Date(item.timestamp).toLocaleDateString('pt-BR')}</td>
                                        <td>{new Date(item.timestamp).toLocaleTimeString('pt-BR')}</td>
                                        <td className="log-name-cell">{item.title}</td>
                                        <td>{item.performer}</td>
                                        <td>{formatDuration(item.duration)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                );
            case 'fullLog':
                return (
                    <table className="reports-table">
                        <thead><tr><th>Data/Hora</th><th>Nome</th><th>Tipo</th><th>Duração</th></tr></thead>
                        <tbody>
                            {(reportData as PlaybackLogEntry[]).map(log => (
                                <tr key={log.id}>
                                    <td>{new Date(log.timestamp).toLocaleString('pt-BR')}</td>
                                    <td className="log-name-cell">{log.name}</td>
                                    <td><span className={`log-type-badge type-${log.type}`}>{log.type}</span></td>
                                    <td>{formatDuration(log.duration)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
            default:
                return null;
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content reports-modal printable-report" onClick={(e) => e.stopPropagation()}>
                <div className="printable-report-header">
                    <h2>{
                        reportType === 'proofOfPerformance' ? 'Relatório de Comprovação de Veiculação' :
                        reportType === 'topArtists' ? 'Relatório de Artistas Mais Tocados' :
                        reportType === 'topTracks' ? 'Relatório de Músicas Mais Tocadas' :
                        reportType === 'topCommercials' ? 'Relatório de Spots Mais Tocados' :
                        reportType === 'genreArtistRotation' ? 'Relatório de Rotação de Gêneros e Artistas' :
                        reportType === 'ecad' ? 'Relatório para ECAD' :
                        'Log de Reprodução Completo'
                    }</h2>
                    {reportType === 'proofOfPerformance' && selectedSpotPath && (
                        <>
                            <p><strong>Spot:</strong> {uniqueSpots.find(s => s.path === selectedSpotPath)?.name}</p>
                            <p><strong>Total de Inserções:</strong> {reportData.length}</p>
                        </>
                    )}
                    {reportType === 'genreArtistRotation' && (
                        <>
                            <p><strong>Total de Gêneros:</strong> {reportData.length}</p>
                            <p><strong>Total de Artistas Únicos:</strong> {(reportData as GenreArtistReportItem[]).reduce((sum, genre) => sum + genre.artists.length, 0)}</p>
                        </>
                    )}
                    <p><strong>Período:</strong> {startDate.split('-').reverse().join('/')} a {endDate.split('-').reverse().join('/')}</p>
                </div>

                <div className="modal-header">
                    <h3><Icon name="analytics"/> Relatórios e Histórico</h3>
                    <button onClick={onClose} className="close-button" aria-label="Fechar"><Icon name="close"/></button>
                </div>
                <div className="reports-modal-body">
                    <div className="report-generator-controls">
                        <div className="form-group">
                            <label>Tipo de Relatório</label>
                            <select value={reportType} onChange={e => {
                                const newType = e.target.value as ReportType;
                                setReportType(newType);
                                setReportData([]);
                                setReportGenerated(false);
                                if (newType !== 'proofOfPerformance') {
                                    setSelectedSpotPath('');
                                }
                            }}>
                                <option value="topTracks">Músicas Mais Tocadas</option>
                                <option value="topArtists">Artistas Mais Tocados</option>
                                <option value="genreArtistRotation">Rotação de Gêneros/Artistas</option>
                                <option value="ecad">Relatório para ECAD</option>
                                <option value="topCommercials">Spots Mais Tocados</option>
                                <option value="proofOfPerformance">Comprovação (Spots)</option>
                                <option value="fullLog">Log de Reprodução Completo</option>
                            </select>
                        </div>
                        {reportType === 'proofOfPerformance' && (
                            <div className="form-group">
                                <label>Spot Comercial</label>
                                <select value={selectedSpotPath} onChange={e => setSelectedSpotPath(e.target.value)}>
                                    <option value="">-- Selecione um Spot --</option>
                                    {uniqueSpots.map(spot => <option key={spot.path} value={spot.path}>{spot.name}</option>)}
                                </select>
                            </div>
                        )}
                        <div className="form-group">
                            <label htmlFor="report-start-date">Data de Início</label>
                            <input type="date" id="report-start-date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label htmlFor="report-end-date">Data de Fim</label>
                            <input type="date" id="report-end-date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                        </div>
                        <button className="btn-confirm" onClick={fetchAndProcessLogs} disabled={isLoading || !isDateRangeValid || (reportType === 'proofOfPerformance' && !selectedSpotPath)}>
                            {isLoading ? 'Gerando...' : 'Gerar Relatório'}
                        </button>
                    </div>

                    <div className="reports-table-container">
                        {renderTable()}
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn-secondary" onClick={handlePrint} disabled={reportData.length === 0 || isLoading}>
                        <Icon name="print"/> Imprimir / Salvar PDF
                    </button>
                    <button className="btn-secondary" onClick={exportToCsv} disabled={reportData.length === 0 || isLoading || reportType === 'fullLog'}>
                        <Icon name="download"/> Exportar (CSV)
                    </button>
                    <button className="btn-secondary" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
};