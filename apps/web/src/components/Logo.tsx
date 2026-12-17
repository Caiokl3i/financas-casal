/** Logo do CaJu: no modo escuro troca para a versão com o nome em creme. */
export function Logo({ className = '', alt = '', width, height }: { className?: string; alt?: string; width: number; height: number }) {
  return (
    <>
      <img className={`${className} logo-light`} src="/caju-logo.svg" alt={alt} width={width} height={height} />
      <img className={`${className} logo-dark`} src="/caju-logo-dark.svg" alt={alt} width={width} height={height} />
    </>
  );
}
