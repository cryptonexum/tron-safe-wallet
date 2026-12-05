interface MetroRequireContext {
  keys(): string[];
  <T = unknown>(id: string): T;
}

declare var require: {
  (id: string): unknown;
  context?: (
    directory: string,
    useSubdirectories?: boolean,
    regExp?: RegExp
  ) => MetroRequireContext;
};
