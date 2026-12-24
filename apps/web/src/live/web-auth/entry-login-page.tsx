'use client';
import { SoloPage } from '@/shell/solo-page';
import { LoginFormPage, type LoginTarget } from './login-form-page';
import { useAccessPath } from './use-access-path';
import { accessApi } from './web-auth-api';

/** Браузер на самому Mac: пароль Web UI відкриває сесію (кука) без сполучення. */
const LOOPBACK_TARGET: LoginTarget = {
  login: ({ password }) => accessApi.localLogin(password),
  idle: false,
  home: '/app',
  footer: 'Пароль Web UI задається на Mac у «Ключах аппки».',
};

/** Сторінка входу гостьової зони: спосіб вибирає шлях, який бачить агент (цей Mac — пароль, LAN і tailnet — підпис). */
export function EntryLoginPage() {
  const path = useAccessPath();
  if (!path) return <SoloPage />;
  return path === 'loopback' ? <LoginFormPage target={LOOPBACK_TARGET} /> : <LoginFormPage />;
}
