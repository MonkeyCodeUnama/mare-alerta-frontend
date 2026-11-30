# Maré Alerta — testes da interface

Rodada de 28/11/2026 com Node 24.14.0, npm 11.19.1 e Chrome 158.0.8127.88. O log ui-final.txt registra 10 verificações aprovadas. As duas capturas mostram o progresso do checklist e a consulta por protocolo com dados sintéticos.

O arquivo tipos-antes.txt preserva o erro TS2339. Em tipos-depois.txt, o código de saída 0 registra a aprovação após a inclusão dos tipos astro/client.

Use um [backend local](https://github.com/MonkeyCodeUnama/mare-alerta-backend/tree/entrega-2av/docs/2av) na porta 8080, com PostgreSQL isolado e CORS para http://127.0.0.1:4321. Configure o [FastAPI local](https://github.com/MonkeyCodeUnama/mare-alerta-ia/tree/entrega-2av/docs/2av) na porta 8000. Em PowerShell, execute na raiz do frontend:

    npm ci
    npm run lint
    npx tsc --noEmit
    $env:PUBLIC_API_BASE_URL = 'http://127.0.0.1:8080'
    npm run build
    npm run preview -- --host 127.0.0.1 --port 4321

Com Chrome instalado e playwright-core acessível pelo Node (via NODE_PATH ou instalação local), execute em outro terminal:

    node docs/2av/verificar-ui.cjs
