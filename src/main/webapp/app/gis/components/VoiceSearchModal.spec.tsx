import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceSearchModal } from './VoiceSearchModal';

afterEach(cleanup);

describe('VoiceSearchModal', () => {
  it('renders inside ResponsiveDialog with circular mic button, closes on Escape and applies search', () => {
    const onClose = vi.fn();
    const onApplySearch = vi.fn();
    render(<VoiceSearchModal isOpen onClose={onClose} onApplySearch={onApplySearch} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('data-ui-overlay')).toBe('true');

    const micButton = document.getElementById('btn-voice-toggle-listening');
    expect(micButton?.className).toContain('rounded-full');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Phan Văn Hớn' }));
    expect(onApplySearch).toHaveBeenCalledWith('Phan Văn Hớn');
  });
});
