/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // El panel no sirve imagenes remotas: los comprobantes de factura no se suben
  // a la nube (solo su URI local en el telefono). Ver backend/README.md.
  images: { remotePatterns: [] },
  // Next 16 genera AGENTS.md/CLAUDE.md dentro de web/ en cada arranque. Este
  // repositorio ya tiene su CLAUDE.md en la raiz y son las reglas que valen;
  // dejar que Next escriba otro dentro de web/ confunde a cualquier agente que
  // lea el mas cercano al archivo que esta editando.
  agentRules: false
};

export default nextConfig;
