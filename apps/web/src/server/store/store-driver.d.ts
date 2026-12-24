// `@store-driver` — webpack-аліас next.config.ts на файл драйвера збірки. Не через tsconfig `paths`: їх Next
// застосовує раніше за аліас і вони перебили б вибір. Тут лише спільна форма, яку мають обидва драйвери.
declare module '@store-driver' {
  export const storeDriver: import('./store-client').StoreDriver;
}
