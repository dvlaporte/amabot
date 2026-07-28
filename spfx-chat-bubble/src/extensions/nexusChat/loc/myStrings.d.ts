declare interface INexusChatStrings {
  Title: string;
  FailedToLoadPlaceholder: string;
}

declare module 'NexusChatStrings' {
  const strings: INexusChatStrings;
  export = strings;
}
