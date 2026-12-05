import { Dialog as DialogPrimitive } from 'radix-ui';

/**
 * Radix dialog parts. The project wraps them in ResponsiveDialog, DetailDrawer and FullscreenDialog; screens use those.
 * Content may sit inside Overlay ("scrollable overlay"), which keeps the scrim > panel structure the CSS expects.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogOverlay = DialogPrimitive.Overlay;
export const DialogContent = DialogPrimitive.Content;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;
export const DialogClose = DialogPrimitive.Close;
