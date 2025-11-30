
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ClockTemplate, ClockTemplateItem, MusicTag } from '../../types';
import { Icon } from '../Icon';
import * as db from '../../db';

// Helper: Calcular coordenadas para o gráfico de pizza
const getCoordinatesForPercent = (percent: number, radius = 100) => {
    const x = Math.cos(2 * Math.PI * percent) * radius;
    const y = Math.sin(2 * Math.PI * percent) * radius;
    return [x, y];
};

export const ClockEditorModal = ({
    isOpen,
    onClose,
    clockIdToEdit,
    onSave,
}: {
    isOpen: boolean;
    onClose: () => void;
    clockIdToEdit?: string;
    onSave: () => void;
}) => {
    const [clockName, setClockName] = useState('Novo Clock');
    const [segments, setSegments] = useState<ClockTemplateItem[]>([]);
    const [availableTags, setAvailableTags] = useState<MusicTag[]>([]);
    
    // Estado do formulário de segmento
    const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);
    const [newSegStart, setNewSegStart] = useState(0);
    const [newSegDuration, setNewSegDuration] = useState(5);
    const [newSegType, setNewSegType] = useState<'tag' | 'fixed' | 'note'>('tag');
    const [newSegValue, setNewSegValue] = useState('');

    const svgRadius = 100;
    const svgCenter = 100; // ViewBox 0 0 200 200

    useEffect(() => {
        if (isOpen) {
            loadTags();
            if (clockIdToEdit) {
                loadClock(clockIdToEdit);
            } else {
                // Reset para novo
                setClockName('Novo Clock');
                setSegments([]);
                setEditingSegmentId(null);
            }
        }
    }, [isOpen, clockIdToEdit]);

    const loadTags = async () => {
        const tags = await db.getAllMusicTags();
        setAvailableTags(tags);
        // Default selection if available
        if (tags.length > 0 && !newSegValue) {
            setNewSegValue(tags[0].id);
        }
    };

    const loadClock = async (id: string) => {
        const clocks = await db.getAllClockTemplates();
        const clock = clocks.find(c => c.id === id);
        if (clock) {
            setClockName(clock.name);
            setSegments(clock.items.sort((a, b) => a.startMinute - b.startMinute));
        }
    };

    const handleSaveClock = async () => {
        const clock: ClockTemplate = {
            id: clockIdToEdit || `clock_${Date.now()}`,
            name: clockName,
            items: segments,
        };
        await db.saveClockTemplate(clock);
        onSave();
        onClose();
    };

    const addOrUpdateSegment = () => {
        if (newSegDuration <= 0) return;

        const newItem: ClockTemplateItem = {
            id: editingSegmentId || `seg_${Date.now()}`,
            startMinute: newSegStart,
            duration: newSegDuration,
            type: newSegType,
            value: newSegValue,
        };

        setSegments(prev => {
            const filtered = prev.filter(s => s.id !== newItem.id);
            // Lógica simples: permite sobreposição por enquanto, mas idealmente validaria
            return [...filtered, newItem].sort((a, b) => a.startMinute - b.startMinute);
        });

        // Reset form but suggest next time slot
        setNewSegStart((newSegStart + newSegDuration) % 60);
        setEditingSegmentId(null);
    };

    const editSegment = (seg: ClockTemplateItem) => {
        setEditingSegmentId(seg.id);
        setNewSegStart(seg.startMinute);
        setNewSegDuration(seg.duration);
        setNewSegType(seg.type as any);
        setNewSegValue(seg.value);
    };

    const deleteSegment = (id: string) => {
        setSegments(prev => prev.filter(s => s.id !== id));
        if (editingSegmentId === id) setEditingSegmentId(null);
    };

    // Renderização do Gráfico
    const renderWedges = () => {
        // Background circle
        const elements = [
            <circle key="bg" cx={svgCenter} cy={svgCenter} r={svgRadius} fill="#1B263B" />
        ];

        segments.forEach(seg => {
            const startPercent = seg.startMinute / 60;
            const durationPercent = seg.duration / 60;
            const endPercent = startPercent + durationPercent;

            const [startX, startY] = getCoordinatesForPercent(startPercent, svgRadius);
            const [endX, endY] = getCoordinatesForPercent(endPercent, svgRadius);

            const largeArcFlag = durationPercent > 0.5 ? 1 : 0;

            const pathData = [
                `M ${svgCenter} ${svgCenter}`,
                `L ${svgCenter + startX} ${svgCenter + startY}`,
                `A ${svgRadius} ${svgRadius} 0 ${largeArcFlag} 1 ${svgCenter + endX} ${svgCenter + endY}`,
                `Z`
            ].join(' ');

            // Resolver cor
            let fillColor = '#555';
            if (seg.type === 'tag') {
                const tag = availableTags.find(t => t.id === seg.value);
                if (tag) fillColor = tag.color;
            } else if (seg.type === 'fixed') {
                fillColor = '#10B981'; // Green for specific files
            } else if (seg.type === 'note') {
                fillColor = '#F59E0B'; // Amber for notes
            }

            elements.push(
                <path
                    key={seg.id}
                    d={pathData}
                    fill={fillColor}
                    className={`clock-wedge ${editingSegmentId === seg.id ? 'selected' : ''}`}
                    onClick={() => editSegment(seg)}
                >
                    <title>{`${seg.startMinute}'-${seg.startMinute+seg.duration}': ${seg.type === 'tag' ? availableTags.find(t=>t.id===seg.value)?.name : seg.value}`}</title>
                </path>
            );
        });
        
        // Draw Minute Markers (every 5 mins)
        for (let i = 0; i < 60; i += 5) {
             const percent = i / 60;
             const [x, y] = getCoordinatesForPercent(percent, svgRadius - 15); // Slightly inside
             // Text needs to be un-rotated relative to the SVG group rotation
             const rotation = i * 6; // degrees
             
             elements.push(
                <g key={`marker-${i}`} transform={`translate(${svgCenter + x}, ${svgCenter + y}) rotate(${90})`}> 
                    <text className="clock-minute-marker" transform={`rotate(${rotation})`}>{i}</text>
                </g>
             );
        }

        return elements;
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content large-modal" onClick={e => e.stopPropagation()} style={{ height: '80vh', maxWidth: '900px' }}>
                <div className="modal-header">
                    <h3><Icon name="schedule" /> Editor de Clocks</h3>
                    <button onClick={onClose} className="close-button"><Icon name="close" /></button>
                </div>
                
                <div className="clock-editor-container">
                    {/* LEFT PANEL: CONTROLS */}
                    <div className="clock-form-panel">
                        <div className="form-group">
                            <label>Nome do Clock</label>
                            <input type="text" value={clockName} onChange={e => setClockName(e.target.value)} placeholder="Ex: Manhã Energia" />
                        </div>

                        <div className="options-section" style={{ backgroundColor: 'var(--bg-tertiary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <h4 style={{ fontSize: '14px', marginBottom: '10px', color: 'var(--text-primary)' }}>{editingSegmentId ? 'Editar Segmento' : 'Adicionar Segmento'}</h4>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Início (Min)</label>
                                    <input type="number" min="0" max="59" value={newSegStart} onChange={e => setNewSegStart(Number(e.target.value))} />
                                </div>
                                <div className="form-group">
                                    <label>Duração (Min)</label>
                                    <input type="number" min="1" max="60" value={newSegDuration} onChange={e => setNewSegDuration(Number(e.target.value))} />
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Tipo</label>
                                <select value={newSegType} onChange={e => setNewSegType(e.target.value as any)}>
                                    <option value="tag">Música por Tag</option>
                                    <option value="note">Nota / Comando</option>
                                    <option value="fixed">Áudio Fixo (Em Breve)</option>
                                </select>
                            </div>

                            {newSegType === 'tag' && (
                                <div className="form-group">
                                    <label>Tag Musical</label>
                                    <select value={newSegValue} onChange={e => setNewSegValue(e.target.value)}>
                                        <option value="">Selecione uma Tag...</option>
                                        {availableTags.map(tag => (
                                            <option key={tag.id} value={tag.id}>{tag.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {newSegType === 'note' && (
                                <div className="form-group">
                                    <label>Descrição da Nota</label>
                                    <input type="text" value={newSegValue} onChange={e => setNewSegValue(e.target.value)} placeholder="Ex: Locução Ao Vivo" />
                                </div>
                            )}
                            
                            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                                <button 
                                    className="btn-confirm" 
                                    style={{ flex: 1, backgroundColor: 'var(--accent-blue)', color: 'white', border: 'none' }} 
                                    onClick={addOrUpdateSegment}
                                >
                                    <Icon name={editingSegmentId ? "check" : "add"} /> {editingSegmentId ? 'Atualizar' : 'Adicionar'}
                                </button>
                                {editingSegmentId && (
                                    <button className="btn-cancel" onClick={() => {
                                        setEditingSegmentId(null);
                                        setNewSegStart(0);
                                        setNewSegDuration(5);
                                    }}>Cancelar</button>
                                )}
                            </div>
                        </div>

                        <ul className="clock-segment-list">
                            {segments.map(seg => {
                                let label = seg.value;
                                let color = '#555';
                                if (seg.type === 'tag') {
                                    const tag = availableTags.find(t => t.id === seg.value);
                                    label = tag ? `Tag: ${tag.name}` : 'Tag Desconhecida';
                                    color = tag ? tag.color : '#555';
                                } else if (seg.type === 'note') {
                                    label = `Nota: ${seg.value}`;
                                    color = '#F59E0B';
                                }

                                return (
                                    <li key={seg.id} className="clock-segment-item">
                                        <span className="segment-time">{String(seg.startMinute).padStart(2, '0')} - {String(seg.startMinute + seg.duration).padStart(2, '0')}</span>
                                        <div className="segment-color-indicator" style={{ backgroundColor: color }}></div>
                                        <span className="segment-details">{label}</span>
                                        <button className="btn-edit" onClick={() => editSegment(seg)} style={{background:'none', border:'none', cursor:'pointer', color:'var(--text-secondary)'}}><Icon name="edit" /></button>
                                        <button className="btn-delete" onClick={() => deleteSegment(seg.id)} style={{background:'none', border:'none', cursor:'pointer', color:'var(--accent-red)'}}><Icon name="delete" /></button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>

                    {/* RIGHT PANEL: VISUALIZATION */}
                    <div className="clock-visual-panel">
                        <svg viewBox="0 0 200 200" className="clock-svg">
                            {renderWedges()}
                            {/* Center Hole for Donut Chart effect */}
                            <circle cx={svgCenter} cy={svgCenter} r={30} fill="var(--bg-secondary)" />
                        </svg>
                        <div style={{ textAlign: 'center', marginTop: '12px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                            Clique nas fatias para editar.
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn-cancel" onClick={onClose}>Cancelar</button>
                    <button className="btn-confirm" onClick={handleSaveClock}>Salvar Clock</button>
                </div>
            </div>
        </div>
    );
};
