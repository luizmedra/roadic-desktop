import React, { useRef, useLayoutEffect, useState } from 'react';
import { Icon } from '../Icon';
import { ContextMenuState } from '../../types';

export const ContextMenu = ({ menu, onAction }: { menu: ContextMenuState | null, onAction: (actionId: string, target: any) => void }) => {
    const menuRef = useRef<HTMLDivElement>(null);
    // State to hold the calculated position. Start off-screen.
    const [position, setPosition] = useState({ top: -9999, left: -9999 });

    useLayoutEffect(() => {
        if (menu && menuRef.current) {
            const menuElement = menuRef.current;
            const { innerWidth, innerHeight } = window;
            
            const menuWidth = menuElement.offsetWidth;
            const menuHeight = menuElement.offsetHeight;

            let left = menu.x;
            let top = menu.y;

            // If the menu overflows the right edge of the viewport,
            // position it to the left of the cursor.
            if (left + menuWidth > innerWidth) {
                left = menu.x - menuWidth;
            }

            // If the menu overflows the bottom edge of the viewport,
            // position it above the cursor.
            if (top + menuHeight > innerHeight) {
                top = menu.y - menuHeight;
            }

            // Prevent the menu from going off-screen on the top or left.
            if (left < 0) left = 5;
            if (top < 0) top = 5;

            setPosition({ top, left });
        }
    }, [menu]); // Rerun when the menu data changes

    if (!menu) return null;

    return (
        <div 
            ref={menuRef}
            className="context-menu" 
            style={{ 
                top: `${position.top}px`, 
                left: `${position.left}px`,
                // Use visibility to prevent flicker while calculating position
                visibility: position.top === -9999 ? 'hidden' : 'visible'
            }}
        >
            <ul>
                {menu.actions.map(action => (
                    <li 
                        key={action.id} 
                        className={action.type === 'destructive' ? 'destructive-action' : ''}
                        // Use onMouseDown to fire before the 'click' event that closes the menu
                        onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onAction(action.id, menu.target);
                        }}
                    >
                        <Icon name={action.icon} />
                        <span>{action.label}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};