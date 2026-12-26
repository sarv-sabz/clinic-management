import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Stethoscope, Zap, Phone } from 'lucide-react';
import { getPhysicalFileNumber, hasPracticeMembership } from '../../context/ClinicContext';
import { formatCurrency, toFarsiDigits } from '../../utils/persianUtils';
import type { Patient } from '../../types';

interface GlobalHoverCardLayerProps {
  patients?: Patient[];
}

interface ActiveHoverState {
  kind: 'patient' | 'text';
  text?: string;
  patientId?: string;
  anchorRect: DOMRect;
  placement: 'top' | 'bottom';
  left: number;
  top: number;
}

const VIEWPORT_PADDING = 10;
const OFFSET_Y = 8;
const OPEN_DELAY_MS = 140;
const CLOSE_DELAY_MS = 90;

export const GlobalHoverCardLayer: React.FC<GlobalHoverCardLayerProps> = ({ patients = [] }) => {
  const [hoverState, setHoverState] = useState<ActiveHoverState | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const activeTriggerRef = useRef<HTMLElement | null>(null);
  const isOverPopupRef = useRef<boolean>(false);
  const isOpenRef = useRef<boolean>(false);

  const patientById = useMemo(() => {
    const map = new Map<string, Patient>();
    for (let i = 0; i < patients.length; i++) {
      map.set(patients[i].id, patients[i]);
    }
    return map;
  }, [patients]);

  useEffect(() => {
    isOpenRef.current = hoverState !== null;
  }, [hoverState]);

  useEffect(() => {
    const clearTimers = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };

    const hideImmediately = () => {
      clearTimers();
      activeTriggerRef.current = null;
      isOverPopupRef.current = false;
      setHoverState(null);
    };

    const scheduleClose = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        if (!isOverPopupRef.current) {
          activeTriggerRef.current = null;
          setHoverState(null);
        }
      }, CLOSE_DELAY_MS);
    };

    const computeAndShow = (el: HTMLElement) => {
      if (!document.body.contains(el)) {
        hideImmediately();
        return;
      }

      const patientId = el.getAttribute('data-patient-hover-id') || undefined;
      const text = (el.getAttribute('data-tooltip') || '').trim();

      const hasPatient = Boolean(patientId && patientById.has(patientId));
      if (!hasPatient && !text) return;

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const kind: 'patient' | 'text' = hasPatient ? 'patient' : 'text';
      const estWidth = kind === 'patient' ? 268 : Math.min(280, Math.max(110, text.length * 6.8 + 28));
      const estHeight = kind === 'patient' ? 132 : 40;

      // Prefer below for rich patient hovercards if near top, otherwise prefer above for crisp action tooltips
      let placement: 'top' | 'bottom';
      if (kind === 'patient') {
        placement = rect.bottom + OFFSET_Y + estHeight <= window.innerHeight - VIEWPORT_PADDING
          ? 'bottom'
          : 'top';
      } else {
        placement = rect.top - OFFSET_Y - estHeight >= VIEWPORT_PADDING
          ? 'top'
          : 'bottom';
      }

      const centerX = rect.left + rect.width / 2;
      const rawLeft = centerX - estWidth / 2;
      const clampedLeft = Math.max(
        VIEWPORT_PADDING,
        Math.min(rawLeft, window.innerWidth - estWidth - VIEWPORT_PADDING)
      );
      const top = placement === 'top'
        ? Math.max(VIEWPORT_PADDING, rect.top - OFFSET_Y)
        : Math.min(window.innerHeight - VIEWPORT_PADDING, rect.bottom + OFFSET_Y);

      setHoverState({
        kind,
        text: text || undefined,
        patientId: hasPatient ? patientId : undefined,
        anchorRect: rect,
        placement,
        left: clampedLeft,
        top
      });
    };

    const findHoverTarget = (node: EventTarget | null): HTMLElement | null => {
      if (!(node instanceof Element)) return null;
      const el = node.closest('[data-patient-hover-id], [title], [data-tooltip]') as HTMLElement | null;
      if (!el) return null;

      // Synchronously promote native title -> data-tooltip so browser's ugly native white box never appears
      if (el.hasAttribute('title')) {
        const rawTitle = el.getAttribute('title') || '';
        el.removeAttribute('title');
        if (rawTitle.trim()) {
          el.setAttribute('data-tooltip', rawTitle.trim());
        } else {
          el.removeAttribute('data-tooltip');
        }
      }

      // Also strip title from any ancestor inside the trigger path so native tooltip doesn't leak from a parent
      let parent = el.parentElement;
      while (parent && parent !== document.body) {
        if (parent.hasAttribute('title')) {
          const pTitle = parent.getAttribute('title') || '';
          parent.removeAttribute('title');
          if (pTitle.trim()) parent.setAttribute('data-tooltip', pTitle.trim());
        }
        parent = parent.parentElement;
      }

      const hasPid = el.hasAttribute('data-patient-hover-id');
      const hasTip = Boolean((el.getAttribute('data-tooltip') || '').trim());
      if (!hasPid && !hasTip) return null;
      return el;
    };

    const activateForElement = (el: HTMLElement) => {
      if (activeTriggerRef.current === el && isOpenRef.current) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        return;
      }

      clearTimers();
      activeTriggerRef.current = el;

      // Zero delay if gliding directly from another open hovercard; otherwise brief 140ms delay
      const delay = isOpenRef.current ? 0 : OPEN_DELAY_MS;
      if (delay === 0) {
        computeAndShow(el);
      } else {
        openTimerRef.current = window.setTimeout(() => {
          openTimerRef.current = null;
          if (activeTriggerRef.current === el) {
            computeAndShow(el);
          }
        }, delay);
      }
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const targetEl = findHoverTarget(e.target);
      if (!targetEl) {
        if (activeTriggerRef.current && !(e.target instanceof Element && e.target.closest('[data-clinic-hovercard="true"]'))) {
          scheduleClose();
        }
        return;
      }
      activateForElement(targetEl);
    };

    const handlePointerOut = (e: PointerEvent) => {
      if (!activeTriggerRef.current) return;
      const related = e.relatedTarget;
      if (related instanceof Element) {
        if (activeTriggerRef.current.contains(related) || related.closest('[data-clinic-hovercard="true"]')) {
          return;
        }
      }
      scheduleClose();
    };

    const handleFocusIn = (e: FocusEvent) => {
      const targetEl = findHoverTarget(e.target);
      if (targetEl) {
        activateForElement(targetEl);
      }
    };

    const handleFocusOut = () => {
      if (activeTriggerRef.current) {
        scheduleClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpenRef.current) {
        hideImmediately();
      }
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('pointerdown', hideImmediately, true);
    window.addEventListener('scroll', hideImmediately, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      clearTimers();
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('pointerdown', hideImmediately, true);
      window.removeEventListener('scroll', hideImmediately, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [patientById]);

  if (!hoverState || typeof document === 'undefined') return null;

  const activePatient = hoverState.patientId ? patientById.get(hoverState.patientId) : undefined;

  if (hoverState.kind === 'patient' && activePatient) {
    const hasDental = hasPracticeMembership(activePatient, 'dental');
    const hasAesthetic = hasPracticeMembership(activePatient, 'aesthetic');
    const hasLaser = hasPracticeMembership(activePatient, 'laser');
    const dentalFile = getPhysicalFileNumber(activePatient, 'dental');
    const aestheticFile = getPhysicalFileNumber(activePatient, 'aesthetic');
    const laserFile = getPhysicalFileNumber(activePatient, 'laser');

    return createPortal(
      <div
        role="tooltip"
        data-clinic-hovercard="true"
        onPointerEnter={() => {
          isOverPopupRef.current = true;
          if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
        }}
        onPointerLeave={() => {
          isOverPopupRef.current = false;
          setHoverState(null);
        }}
        style={{
          position: 'fixed',
          left: `${hoverState.left}px`,
          top: `${hoverState.top}px`,
          transform: hoverState.placement === 'top' ? 'translateY(-100%)' : undefined,
          zIndex: 9990
        }}
        className="w-[268px] pointer-events-auto"
      >
        <div
          style={{ ['--hc-enter-y' as any]: hoverState.placement === 'top' ? '5px' : '-5px' }}
          className="clinic-hovercard-popup bg-white/98 backdrop-blur-md text-slate-800 rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 p-3 space-y-2.5 text-right font-vazirmatn"
        >
          {/* Header: Avatar + Name + Mobile */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-50 to-teal-50 border border-indigo-200/70 text-indigo-700 font-black flex items-center justify-center text-sm shrink-0">
              {activePatient.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold text-xs text-slate-900 truncate">{activePatient.name}</p>
              <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1 mt-0.5">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="dir-ltr">{toFarsiDigits(activePatient.mobile || '-')}</span>
              </p>
            </div>
          </div>

          {/* Practice File Number Badges */}
          {(hasDental || hasAesthetic || hasLaser) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {hasAesthetic && (
                <span className="px-1.5 py-0.5 bg-purple-50 text-purple-900 border border-purple-200/80 rounded-md font-bold text-[10px] inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-purple-600" />
                  <span>زیبایی: {toFarsiDigits(aestheticFile || '-')}</span>
                </span>
              )}
              {hasDental && (
                <span className="px-1.5 py-0.5 bg-teal-50 text-teal-900 border border-teal-200/80 rounded-md font-bold text-[10px] inline-flex items-center gap-1">
                  <Stethoscope className="w-3 h-3 text-teal-600" />
                  <span>دندان: {toFarsiDigits(dentalFile || '-')}</span>
                </span>
              )}
              {hasLaser && (
                <span className="px-1.5 py-0.5 bg-fuchsia-50 text-fuchsia-900 border border-fuchsia-200/80 rounded-md font-bold text-[10px] inline-flex items-center gap-1">
                  <Zap className="w-3 h-3 text-fuchsia-600" />
                  <span>لیزر: {toFarsiDigits(laserFile || '-')}</span>
                </span>
              )}
            </div>
          )}

          {/* Footer: Financial Balance + Hint */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
            <span
              className={`font-extrabold px-2 py-0.5 rounded-lg ${
                activePatient.balance < 0
                  ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                  : activePatient.balance > 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {activePatient.balance < 0 && `بدهکار: ${formatCurrency(Math.abs(activePatient.balance))}`}
              {activePatient.balance > 0 && `بستانکار: ${formatCurrency(activePatient.balance)}`}
              {activePatient.balance === 0 && 'تسویه کامل'}
            </span>
            <span className="text-[10px] text-indigo-600 font-bold shrink-0">
              مشاهده پرونده ←
            </span>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Sleek compact HoverCard tooltip for all standard controls, icons, and truncated texts
  if (!hoverState.text) return null;

  return createPortal(
    <div
      role="tooltip"
      data-clinic-hovercard="true"
      onPointerEnter={() => {
        isOverPopupRef.current = true;
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      }}
      onPointerLeave={() => {
        isOverPopupRef.current = false;
        setHoverState(null);
      }}
      style={{
        position: 'fixed',
        left: `${hoverState.left}px`,
        top: `${hoverState.top}px`,
        transform: hoverState.placement === 'top' ? 'translateY(-100%)' : undefined,
        zIndex: 9990
      }}
      className="max-w-[280px] pointer-events-auto"
    >
      <div
        style={{ ['--hc-enter-y' as any]: hoverState.placement === 'top' ? '4px' : '-4px' }}
        className="clinic-hovercard-popup bg-slate-900/95 backdrop-blur-md text-white rounded-xl border border-slate-700/80 shadow-lg shadow-slate-950/20 px-3 py-1.5 text-[11px] font-bold leading-relaxed text-right font-vazirmatn"
      >
        {hoverState.text}
      </div>
    </div>,
    document.body
  );
};
