import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Sparkles } from './icons.jsx';

export default function FilterDropdown({
  value,
  onChange,
  options,
  ariaLabel = 'Choose filter',
  hint = 'Synced with friend',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const selected = options.find((o) => o.id === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="filter-dropdown" ref={containerRef}>
      <button
        type="button"
        className="filter-dropdown-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
      >
        <Sparkles size={14} className="filter-dd-sparkle" />
        <span
          className="filter-swatch-dot"
          style={{ background: selected?.swatch }}
        />
        <span className="filter-dd-label">{selected?.label}</span>
        <ChevronDown
          size={14}
          className={`filter-dd-chevron ${open ? 'open' : ''}`}
        />
      </button>

      {open && (
        <div className="filter-dropdown-menu" role="listbox" aria-label={ariaLabel}>
          {hint && (
            <div className="filter-dd-head">
              <span>{hint}</span>
            </div>
          )}
          <div className="filter-dd-options">
            {options.map((opt) => {
              const isSelected = opt.id === value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`filter-dropdown-option ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                >
                  <span
                    className="filter-swatch-dot"
                    style={{ background: opt.swatch }}
                  />
                  <span>{opt.label}</span>
                  {isSelected && <Check size={13} className="filter-dd-check" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
