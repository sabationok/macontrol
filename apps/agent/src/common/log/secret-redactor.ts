const SECRET_NAME = /TOKEN|SECRET|KEY|PASSWORD|PASS|AUTH|COOKIE|SIGN/i;

export class SecretRedactor {
  private readonly namesByValue = new Map<string, string>();
  private registeredValues?: RegExp;

  registerSecret(name: string, value: string): void {
    if (value.length < 8 || this.namesByValue.has(value)) return;
    this.namesByValue.set(value, name);
    this.registeredValues = undefined;
  }

  registerFromEnv(env: NodeJS.ProcessEnv): void {
    for (const [name, value] of Object.entries(env)) {
      if (value !== undefined && SECRET_NAME.test(name)) this.registerSecret(name, value);
    }
  }

  redact(text: string): string {
    if (this.namesByValue.size > 0) {
      this.registeredValues ??= new RegExp(
        [...this.namesByValue.keys()]
          .sort((a, b) => b.length - a.length)
          .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('|'),
        'g',
      );
      text = text.replace(this.registeredValues, (value) => `‹secret:${this.namesByValue.get(value)}›`);
    }

    return text
      .replace(/(\bBearer\s+)[^\s"',;<>]+/gi, '$1‹masked›')
      .replace(/\d{6,}:[\w-]{30,}/g, '‹masked:telegram›')
      .replace(/(\b(?:token|key|secret)=)[^\s&#"'<>]+/gi, '$1‹masked›')
      .replace(/("([^"\\]*)"\s*:\s*)"(?:[^"\\]|\\[\s\S])*"/g, (field, prefix: string, name: string) =>
        SECRET_NAME.test(name) ? `${prefix}"‹masked›"` : field,
      );
  }
}

export const secretRedactor = new SecretRedactor();
