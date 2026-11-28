import { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

/**
 * Simple, accessible input with dropdown suggestions matching CareSync's .form-control styling.
 * Shows suggestions on focus, narrows them as the user types, allows selecting or manual typing,
 * and includes a clear button when a value is present.
 */
export function SuggestionInput({
  id,
  name,
  label,
  value,
  placeholder,
  suggestions = [],
  onChange,
  onSelect,
  onClear,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const query = value.trim().toLowerCase();
  const filteredSuggestions = suggestions.filter((item) => {
    const labelText = typeof item === 'string' ? item : item.label;
    if (!query) return true;
    return labelText.toLowerCase().includes(query);
  });

  function chooseSuggestion(item) {
    const selectedValue = typeof item === 'string' ? item : item.value;
    setIsOpen(false);
    if (onSelect) {
      onSelect(selectedValue);
    } else {
      onChange({ target: { name, value: selectedValue } });
    }
  }

  return (
    <div className="cs-suggest" ref={containerRef}>
      <label className="cs-dir-label" htmlFor={id}>
        {label}
        <div className="cs-suggest-wrap">
          <input
            aria-autocomplete="list"
            aria-expanded={isOpen}
            autoComplete="off"
            className="form-control cs-suggest-input"
            id={id}
            name={name}
            onChange={(event) => {
              onChange(event);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setIsOpen(false);
            }}
            placeholder={placeholder}
            type="text"
            value={value}
          />
          <div className="cs-suggest-actions">
            {value && (
              <button
                aria-label={`Clear ${label.toLowerCase()}`}
                className="cs-suggest-icon-btn"
                onClick={() => {
                  setIsOpen(false);
                  if (onClear) {
                    onClear();
                  } else {
                    onChange({ target: { name, value: '' } });
                  }
                }}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            )}
            <button
              aria-label={`Toggle ${label.toLowerCase()} suggestions`}
              className="cs-suggest-icon-btn"
              onClick={() => setIsOpen((open) => !open)}
              tabIndex={-1}
              type="button"
            >
              <ChevronDown aria-hidden="true" size={15} />
            </button>
          </div>
        </div>
      </label>

      {isOpen && filteredSuggestions.length > 0 && (
        <ul
          className="cs-suggest-list"
          role="listbox"
        >
          {filteredSuggestions.map((item) => {
            const key = typeof item === 'string' ? item : item.value;
            const itemLabel = typeof item === 'string' ? item : item.label;
            const itemHint = typeof item === 'string' ? '' : item.hint;
            return (
              <li key={key} role="option" aria-selected={value.toLowerCase() === key.toLowerCase()}>
                <button
                  className="cs-suggest-option"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    chooseSuggestion(item);
                  }}
                  type="button"
                >
                  <span className="cs-suggest-option-label">{itemLabel}</span>
                  {itemHint && <span className="cs-suggest-option-hint">{itemHint}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
