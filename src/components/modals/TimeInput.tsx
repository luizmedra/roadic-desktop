import React, { useState, useRef, useEffect } from 'react';

export const TimeInput = ({ label, value, onChange }: { label: string, value: string | undefined, onChange: (newTime: string) => void }) => {
    const [inputValue, setInputValue] = useState(value || '');
    const prevInputValueRef = useRef('');

    useEffect(() => {
        setInputValue(value || '');
        prevInputValueRef.current = value || '';
    }, [value]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        
        if (val.length < prevInputValueRef.current.length) {
            setInputValue(val);
            prevInputValueRef.current = val;
            return;
        }

        let digits = val.replace(/\D/g, '');
        if (digits.length > 4) {
            digits = digits.slice(0, 4);
        }

        let maskedValue = digits;
        if (digits.length > 2) {
            maskedValue = `${digits.slice(0, 2)}:${digits.slice(2)}`;
        }

        setInputValue(maskedValue);
        prevInputValueRef.current = maskedValue;
    };

    const handleBlur = () => {
        const [hStr, mStr] = inputValue.split(':');
        
        let h = parseInt(hStr, 10) || 0;
        let m = parseInt(mStr, 10) || 0;

        h = Math.min(Math.max(h, 0), 23);
        m = Math.min(Math.max(m, 0), 59);
        
        const formattedTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        
        setInputValue(formattedTime);
        prevInputValueRef.current = formattedTime;

        if (formattedTime !== value) {
            onChange(formattedTime);
        }
    };

    return (
        <div className="form-group">
            <label>{label}</label>
            <input
                type="text"
                value={inputValue}
                onChange={handleInputChange}
                onBlur={handleBlur}
                onFocus={(e) => e.target.select()}
                placeholder="HH:MM"
                maxLength={5}
                aria-label={label}
            />
        </div>
    );
};
