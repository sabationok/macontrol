// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/discovery
const classes = Symbol('class capabilities');
const methods = Symbol('method capabilities');

interface Declaration {
  capability: string;
  owner: string;
  value: unknown;
}

interface MethodDeclaration {
  capability: string;
  key: string;
  method: Function;
  options?: unknown;
}

export function classCapabilities(target: Function): Declaration[] {
  return Reflect.getOwnMetadata(classes, target) ?? [];
}

export function methodCapabilities(target: object): MethodDeclaration[] {
  return Reflect.getOwnMetadata(methods, target) ?? [];
}

export function createCapabilityDecorator<V>(capability: string) {
  return (owner: string, value: V): ClassDecorator => (target) => {
    Reflect.defineMetadata(classes, [...classCapabilities(target), { capability, owner, value }], target);
  };
}

export function createMethodCapability<O = undefined>(capability: string) {
  return (key: string, options?: O): MethodDecorator => (target, _property, descriptor) => {
    const method = descriptor.value;
    if (typeof method !== 'function') throw new TypeError(`${capability}.${key} requires a method`);
    Reflect.defineMetadata(methods, [...methodCapabilities(target), { capability, key, method, options }], target);
  };
}
