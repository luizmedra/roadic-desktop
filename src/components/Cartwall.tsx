

import React, { useState, useRef } from 'react';
import { CartPadType } from '../types';
import { Icon } from './Icon';
import { formatDuration } from '../utils';

// FIX: Changed the component definition to React.FC to correctly handle the 'key' prop in lists.
interface CartwallPadProps {
    pad: CartPadType;
    onClick: (padNum: number) => void;
    onDrop: (padNum: number, path: string, category: string) => void;
    onContextMenu: (e: React.MouseEvent, pad: CartPadType) => void;
}

const CartwallPad: React.FC<CartwallPadProps> = ({ pad, onClick, onDrop, onContextMenu }) => {
    const [dragOver, setDragOver] = useState(false);
    const padRef = useRef<HTMLButtonElement>(null);
    const progress = pad.totalDuration > 0 ? (pad.currentTime / pad.totalDuration) * 100 : 0;
    const remainingTime = pad.totalDuration - pad.currentTime;
    
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const path = e.dataTransfer.getData('application/x-roadic-node-path');
        const type = e.dataTransfer.getData('application/x-roadic-node-type');
        const category = e.dataTransfer.getData('application/x-roadic-src-category');
        
        if (type === 'file' && path) {
            onDrop(pad.num, path, category);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(true);
    };

    const handleDragLeave = () => {
        setDragOver(false);
    };

    const isDisabled = (!pad.path && !dragOver) || pad.isOffline;

    return (
        <button
            ref={padRef}
            className={`cartwall-pad ${pad.isPlaying ? 'playing' : ''} ${dragOver ? 'drag-over' : ''} ${pad.isOffline ? 'offline-item' : ''}`}
            style={{ backgroundColor: pad.path ? pad.color : undefined }}
            onClick={() => onClick(pad.num)}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onContextMenu={(e) => onContextMenu(e, pad)}
            disabled={isDisabled}
        >
            {pad.path && pad.isPlaying && <div className="pad-progress-bar" style={{ height: `${progress}%` }}></div>}
            <div className="pad-content">
                <span className="pad-number">{pad.num}</span>
                {pad.path ? (
                    <div className="pad-info">
                        <span className="pad-name" title={pad.name}>
                            {pad.isOffline && <Icon name="cloud_off" style={{fontSize: '12px', marginRight: '4px'}} />}
                            {pad.name}
                        </span>
                        {pad.isPlaying ? <span className="pad-timer">{formatDuration(remainingTime)}</span> : <span className="pad-duration">{formatDuration(pad.totalDuration)}</span>}
                    </div>
                ) : <span />}
                <span className="pad-key">{pad.key}</span>
            </div>
        </button>
    );
};

export const Cartwall = ({ pads, onPadClick, onPadDrop, onContextMenu }: {
    pads: CartPadType[],
    onPadClick: (padNum: number) => void;
    onPadDrop: (padNum: number, path: string, category: string) => void;
    onContextMenu: (e: React.MouseEvent, pad: CartPadType) => void;
}) => (
    <aside className="panel cartwall-panel">
        <div className="cartwall-header">
            <h2>Cartwall</h2>
        </div>
        <div className="cartwall-grid">
            {pads.map(pad => (
                <CartwallPad key={pad.num} pad={pad} onClick={onPadClick} onDrop={onPadDrop} onContextMenu={onContextMenu} />
            ))}
        </div>
    </aside>
);