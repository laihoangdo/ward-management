import React, { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useOverlaySurface } from './overlayStack';

export interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  mode?: 'modal' | 'non-modal';
  collapsible?: boolean;
  collapsed?: boolean;
  collapseDisabled?: boolean;
  onToggleCollapse?: () => void;
  preventClose?: boolean;
  closeDisabled?: boolean;
  closeLabel?: string;
  portalContainer?: Element | null;
  className?: string;
  children: React.ReactNode;
}

/** Right-docked detail drawer on desktop/tablet (≥ 768px) and bottom sheet on mobile (< 768px). */
export function DetailDrawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  headerActions,
  footer,
  mode = 'modal',
  collapsible = false,
  collapsed,
  collapseDisabled = false,
  onToggleCollapse,
  preventClose = false,
  closeDisabled = false,
  closeLabel,
  portalContainer,
  className,
  children,
}: DetailDrawerProps): React.ReactPortal | null {
  const titleId = useId();
  const bodyId = useId();
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const pointerDownInsideRef = useRef(false);

  const isModal = mode !== 'non-modal';
  const isCollapsed = collapsed !== undefined ? collapsed : internalCollapsed;
  const container = open ? (portalContainer ?? document.body) : null;
  const panelRef = useOverlaySurface({
    open,
    modal: isModal,
    preventClose,
    onClose,
    ownerDocument: container?.ownerDocument,
  });

  if (!open || !container) return null;

  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      setInternalCollapsed(prev => !prev);
    }
  };

  return createPortal(
    <div
      className={`ui-drawer-scrim${isModal ? '' : ' ui-drawer-scrim--passthrough'}`}
      onMouseDown={event => {
        pointerDownInsideRef.current = event.target !== event.currentTarget;
      }}
      onClick={event => {
        const startedInside = pointerDownInsideRef.current;
        pointerDownInsideRef.current = false;
        if (isModal && !startedInside && event.target === event.currentTarget && !preventClose) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={isModal ? 'true' : 'false'}
        aria-labelledby={titleId}
        data-ui-overlay="true"
        tabIndex={-1}
        className={`ui-drawer${isCollapsed ? ' ui-drawer--collapsed' : ''}${className ? ` ${className}` : ''}`}
      >
        <div className="ui-drawer-head">
          <div className="ui-drawer-heading">
            <h2 id={titleId} className="ui-drawer-title">
              {title}
            </h2>
            {subtitle !== undefined && subtitle !== null && subtitle !== false && <p className="ui-drawer-subtitle">{subtitle}</p>}
            {badge !== undefined && badge !== null && badge !== false && <div className="ui-drawer-badge">{badge}</div>}
          </div>
          <div className="ui-drawer-head-actions">
            {headerActions !== undefined && headerActions !== null && headerActions !== false && (
              <div className="ui-drawer-header-extra">{headerActions}</div>
            )}
            {Boolean(collapsible) && (
              <button
                type="button"
                className="ui-drawer-icon-btn"
                disabled={collapseDisabled}
                aria-expanded={!isCollapsed}
                aria-controls={bodyId}
                aria-label={isCollapsed ? 'Mở rộng' : 'Thu gọn'}
                onClick={handleToggleCollapse}
              >
                {isCollapsed ? <ChevronUp aria-hidden="true" size={20} /> : <ChevronDown aria-hidden="true" size={20} />}
              </button>
            )}
            <button
              type="button"
              className="ui-drawer-icon-btn"
              disabled={closeDisabled}
              aria-label={closeLabel || 'Đóng'}
              onClick={onClose}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>
        </div>
        {!isCollapsed && (
          <>
            <div id={bodyId} className="ui-drawer-body">
              {children}
            </div>
            {footer !== undefined && footer !== null && footer !== false && <div className="ui-drawer-foot">{footer}</div>}
          </>
        )}
      </div>
    </div>,
    container,
  );
}
