// A função de lembretes usa a MESMA regra do "urgente" da tela Hoje. Como a função publicada só enxerga a própria pasta,
// as regras são copiadas para lá. Rode antes de publicar (npm run regras:lembretes); tests/lembretes.test.mjs falha se divergirem.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const raiz = fileURLToPath(new URL('..', import.meta.url)), destino = join(raiz, 'supabase', 'functions', 'lembretes', 'regras');
mkdirSync(destino, { recursive: true });
for (const f of ['recomendacoes', 'elegibilidade', 'simulacao', 'checklist', 'fluxo', 'recesso']) copyFileSync(join(raiz, 'js', 'logic', f + '.js'), join(destino, f + '.js'));
console.log('regras copiadas para', destino);
