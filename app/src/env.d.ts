import 'react'
declare module 'react' {
  // Custom properties on `style`.
  interface CSSProperties { [name: `--${string}`]: string | number | undefined }
}
declare module '*.css' {}
