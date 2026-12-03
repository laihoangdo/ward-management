import React, { useState, useMemo, useRef, useEffect, useId } from 'react';
import { Search, Check, ChevronDown, X, Plus } from 'lucide-react';

export interface SearchableSelectProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  searchPlaceholder?: string;
  required?: boolean;
  allowCustom?: boolean;
  accentColor?: 'blue' | 'indigo' | 'emerald';
  icon?: React.ReactNode;
  hint?: string;
  className?: string;
}

function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder = 'Chọn một mục...',
  searchPlaceholder = 'Nhập tìm kiếm...',
  required = false,
  allowCustom = true,
  accentColor = 'blue',
  icon,
  hint,
  className = '',
}) => {
  const controlId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Filter options based on normalized Vietnamese search term
  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const normQ = normalizeVietnamese(searchTerm);
    return options.filter(opt => {
      const normOpt = normalizeVietnamese(opt);
      return normOpt.includes(normQ);
    });
  }, [options, searchTerm]);

  // Check if current search term is an exact match in options
  const isExactMatch = useMemo(() => {
    const normQ = normalizeVietnamese(searchTerm);
    return options.some(opt => normalizeVietnamese(opt) === normQ);
  }, [options, searchTerm]);

  const handleToggle = () => {
    setIsOpen(prev => {
      const next = !prev;
      if (next) {
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
      return next;
    });
  };

  useEffect(() => {
    setActiveIndex(0);
  }, [searchTerm, isOpen]);
  useEffect(() => {
    if (isOpen) document.getElementById(`${controlId}-option-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [controlId, activeIndex, isOpen]);
  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
    setSearchTerm('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(index => Math.max(0, Math.min(filteredOptions.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[Math.min(activeIndex, filteredOptions.length - 1)]);
      } else if (allowCustom && searchTerm.trim()) {
        handleSelect(searchTerm.trim());
      }
    }
  };

  const borderFocusClass =
    accentColor === 'indigo'
      ? 'focus:border-indigo-500 border-indigo-500 ring-2 ring-indigo-500/20' // taste-skill-ignore: accentColor cấu hình có sẵn; giữ giao diện component và focus state
      : accentColor === 'emerald'
        ? 'focus:border-emerald-500 border-emerald-500 ring-2 ring-emerald-500/20'
        : 'focus:border-[var(--gis-primary,#1c4e3a)] border-[var(--gis-primary,#1c4e3a)] ring-2 ring-emerald-600/20';

  const checkBadgeBg =
    accentColor === 'indigo' ? 'bg-indigo-600' : accentColor === 'emerald' ? 'bg-emerald-600' : 'bg-[var(--gis-primary,#1c4e3a)]'; // taste-skill-ignore: màu cấu hình đồng bộ focus và dấu chọn

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {label && (
        <div className="flex items-center justify-between mb-1">
          <label id={`${controlId}-label`} className="block font-bold text-[var(--gis-text,#172c35)] text-xs">
            {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
          </label>
          {hint && <span className="text-[12px] text-[var(--gis-muted,#526170)]">{hint}</span>}
        </div>
      )}

      {/* Trigger Button */}
      <div
        ref={triggerRef}
        role="combobox"
        tabIndex={0}
        aria-label={label || placeholder}
        aria-expanded={isOpen}
        aria-controls={isOpen ? controlId + '-list' : undefined}
        aria-haspopup="listbox"
        aria-required={required}
        onKeyDown={event => {
          if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
            event.preventDefault();
            if (!isOpen) handleToggle();
            else searchInputRef.current?.focus();
          }
        }}
        onClick={handleToggle}
        className={`w-full px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)] border rounded-xl cursor-pointer transition flex items-center justify-between text-xs select-none min-h-[40px] ${
          isOpen ? borderFocusClass : 'border-[var(--gis-control-border,#84939c)] hover:border-[var(--gis-accent-text,#1c4e3a)]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {Boolean(icon) && <span className="text-[var(--gis-muted,#526170)] shrink-0">{icon}</span>}
          {value ? (
            <span className="font-bold text-[var(--gis-text,#172c35)] truncate">{value}</span>
          ) : (
            <span className="text-[var(--gis-muted,#526170)] italic truncate">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[var(--gis-accent-text,#1c4e3a)]' : 'text-[var(--gis-muted,#526170)]'
            }`}
          />
        </div>
      </div>

      {/* Hidden input for HTML form validation */}
      <input
        type="text"
        value={value}
        onChange={() => {}}
        aria-label={label || placeholder}
        onInvalid={() => {
          triggerRef.current?.focus();
          if (!isOpen) handleToggle();
        }}
        required={required}
        className="sr-only"
        tabIndex={-1}
      />

      {/* Dropdown Popup */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] border border-[var(--gis-border,#dce3e6)] rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 flex flex-col max-h-64 text-xs">
          {/* Search Box */}
          <div className="p-2 border-b border-[var(--gis-border,#dce3e6)] bg-[var(--gis-surface-soft,#f1f5f3)]">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--gis-muted,#526170)] absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                role="combobox"
                aria-label={searchPlaceholder}
                aria-expanded={isOpen}
                aria-controls={controlId + '-list'}
                aria-autocomplete="list"
                aria-activedescendant={
                  filteredOptions.length ? controlId + '-option-' + Math.min(activeIndex, filteredOptions.length - 1) : undefined
                }
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-10 py-1.5 bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-control-border,#84939c)] rounded-lg text-xs text-[var(--gis-text,#172c35)] placeholder:text-[var(--gis-muted,#526170)] focus:outline-hidden focus:ring-2 focus:ring-[var(--gis-focus,#2563eb)] font-medium"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-1 p-2 text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] rounded-md inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="mt-1 flex items-center justify-between text-[12px] text-[var(--gis-muted,#526170)] px-1">
              <span>
                Khớp <strong className="text-[var(--gis-accent-text,#1c4e3a)] font-bold">{filteredOptions.length}</strong> /{' '}
                {options.length}
              </span>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="text-[var(--gis-accent-text,#1c4e3a)] hover:underline cursor-pointer"
                >
                  Tất cả
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div
            id={controlId + '-list'}
            role="listbox"
            aria-label={label || placeholder}
            className="overflow-y-auto flex-1 divide-y divide-[var(--gis-border,#dce3e6)] max-h-48"
          >
            {/* Custom option when no exact match and allowCustom is true */}
            {allowCustom && searchTerm.trim() && !isExactMatch && (
              <div
                role="option"
                aria-selected={false}
                tabIndex={0}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSelect(searchTerm.trim());
                  }
                }}
                onClick={() => handleSelect(searchTerm.trim())}
                className="p-2.5 px-3 flex items-center gap-2 cursor-pointer bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-on-selected,#153c2c)] font-semibold transition"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--gis-accent-text,#1c4e3a)] shrink-0" />
                <span className="truncate">
                  Sử dụng: <strong className="underline">"{searchTerm.trim()}"</strong>
                </span>
                <span className="text-[12px] text-[var(--gis-on-selected,#153c2c)] ml-auto bg-[var(--gis-surface,#ffffff)] border border-[var(--gis-border,#dce3e6)] px-1.5 py-0.5 rounded shrink-0">
                  Mới
                </span>
              </div>
            )}

            {filteredOptions.length === 0 && (!allowCustom || !searchTerm.trim()) ? (
              <div className="p-4 text-center text-[var(--gis-muted,#526170)]">
                <p>Không tìm thấy mục nào khớp</p>
              </div>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = opt === value;
                return (
                  <div
                    key={opt}
                    id={controlId + '-option-' + index}
                    role="option"
                    aria-selected={isSelected}
                    data-active={index === activeIndex}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelect(opt)}
                    className={`p-2.5 px-3 flex items-center justify-between gap-2 cursor-pointer transition min-h-[40px] ${
                      isSelected
                        ? 'bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-on-selected,#153c2c)] font-bold'
                        : 'hover:bg-[var(--gis-surface-soft,#f1f5f3)] text-[var(--gis-text,#172c35)]'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && (
                      <div className={`w-4 h-4 rounded-full ${checkBadgeBg} text-white flex items-center justify-center shrink-0`}>
                        <Check className="w-2.5 h-2.5" />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
