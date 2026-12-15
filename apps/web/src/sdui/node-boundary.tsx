'use client';
import { Component, type ReactNode } from 'react';
import { reportDebug } from '@/live/debug-reporter';

/**
 * Вузол, що впав при малюванні, не кладе всю сторінку: на його місці коротка плашка, а сервер (поки записує веб)
 * отримує звіт `render.error` з id вузла.
 */
export class NodeBoundary extends Component<{ id: string; type: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    reportDebug({ kind: 'render.error', name: `${this.props.type}#${this.props.id}`, message: error.message });
  }

  render() {
    if (this.state.failed) return <p className="u-json-empty">Не вдалося показати цей блок</p>;
    return this.props.children;
  }
}
