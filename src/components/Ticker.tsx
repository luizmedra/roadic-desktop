import React from 'react';
import { TickerItem } from '../types';

export const Ticker = ({ items }: { items: TickerItem[] }) => {
    if (!items || items.length === 0) {
        return null;
    }

    // A duração da animação é ajustada com base no comprimento do texto para manter uma velocidade de rolagem consistente
    const fullTextLength = items.reduce((acc, item) => acc + item.label.length + item.value.length, 0);
    const animationDuration = Math.max(20, fullTextLength / 5);

    const renderItems = () => items.map((item, index) => (
        <span key={index} className="ticker-item">
            <span className="ticker-label">{item.label}:</span>
            <span className="ticker-value">{item.value}</span>
        </span>
    ));

    return (
        <div className="ticker-container" aria-live="off" aria-hidden="true">
            <div 
                className="ticker-content" 
                style={{ animationDuration: `${animationDuration}s` }}
            >
                {renderItems()}
                {renderItems()}
            </div>
        </div>
    );
};