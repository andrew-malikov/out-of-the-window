declare const Bun: {
  write(path: string | URL, data: string): Promise<number>;
};
