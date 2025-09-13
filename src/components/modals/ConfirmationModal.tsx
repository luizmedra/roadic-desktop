import React from 'react';
import { Icon } from '../Icon';

export const ConfirmationModal = ({
    isOpen,
    title,
    message,
    onConfirm,
    onCancel,
    confirmText = "Confirmar",
    cancelText = "Cancelar",
    isAlert = false,
    confirmButtonClass = "btn-confirm",
}: {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
    confirmText?: string;
    cancelText?: string;
    isAlert?: boolean;
    confirmButtonClass?: string;
}) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" style={{ zIndex: 2000 }}>
            <div className="modal-content confirmation-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{isAlert ? <Icon name="warning" style={{ color: 'var(--accent-red)'}} /> : <Icon name="help_outline" />} {title}</h3>
                </div>
                <p className="confirmation-message">{message}</p>
                <div className="modal-footer">
                    {!isAlert && <button className="btn-cancel" onClick={onCancel}>{cancelText}</button>}
                    <button className={confirmButtonClass} onClick={onConfirm}>{isAlert ? "OK" : confirmText}</button>
                </div>
            </div>
        </div>
    );
};