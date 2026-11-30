const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');

const app = 'http://127.0.0.1:4321';
const api = 'http://127.0.0.1:8080';
const email = `ui-2av-${Date.now()}@example.test`;
const senha = 'SenhaLocal8!';
const comercio = 'Comércio sintético 2AV';
const titulo = 'Ocorrência sintética 2AV';
let failures = 0;

async function capture(page, name) {
  await page.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
}

async function check(name, run) {
  try {
    const detail = await run();
    console.log(`${name} APROVADO | ${detail}`);
  } catch (error) {
    failures += 1;
    console.error(`${name} FALHOU | ${error.message}`);
  }
}

function waitResponse(page, pathname, method = 'GET') {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.origin === api && url.pathname === pathname && response.request().method() === method;
  });
}

async function credentials(page, address, password) {
  await page.locator('#auth-email').fill(address);
  await page.locator('#auth-password').fill(password);
}

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--no-proxy-server'],
  });
  console.log(`Chrome ${browser.version()} | ${new Date().toISOString()} | ${app} → ${api}`);
  try {
    const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Belem',
      viewport: { width: 1440, height: 1000 } });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return [app, api].includes(url.origin) ? route.continue() : route.abort();
    });
    context.setDefaultTimeout(12_000);
    const page = await context.newPage();
    const visit = async (route) => {
      await page.goto(app + route, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    };

    await check('UI-01/inválido', async () => {
      await visit('/cadastro');
      const posts = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url() === api + '/auth/registro') posts.push(request);
      });
      await credentials(page, 'invalido-2av@example.test', '1234567');
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      assert.equal(await page.locator('#auth-password').evaluate((input) => input.validity.tooShort), true);
      assert.equal(posts.length, 0);
      await capture(page, 'ui-01-senha-curta');
      return 'senha de 7 caracteres barrada pela validação nativa, sem POST';
    });

    await check('UI-01/válido', async () => {
      await visit('/cadastro');
      await credentials(page, email, senha);
      await page.getByRole('button', { name: 'Continuar', exact: true }).click();
      await page.locator('#auth-business-name').fill(comercio);
      await page.locator('#auth-phone').fill('91999990000');
      const response = waitResponse(page, '/auth/registro', 'POST');
      await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
      assert.equal((await response).status(), 201);
      await page.waitForURL(/\/dashboard\/?$/);
      await capture(page, 'ui-01-painel-apos-cadastro');
      return 'CAMPINA e MERCADO, POST 201, painel aberto';
    });

    await page.evaluate(() => localStorage.clear());
    await check('UI-02/inválido', async () => {
      await visit('/entrar');
      await credentials(page, email, 'Senha incorreta');
      const response = waitResponse(page, '/auth/login', 'POST');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      assert.equal((await response).status(), 401);
      await page.getByRole('alert').filter({ hasText: /e-mail ou senha incorretos/i }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('mare_alerta_token') === null), true);
      await capture(page, 'ui-02-login-recusado');
      return 'POST 401, erro visível e sessão ausente';
    });

    await check('UI-02/válido', async () => {
      await visit('/entrar');
      await credentials(page, email, senha);
      const response = waitResponse(page, '/auth/login', 'POST');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      assert.equal((await response).status(), 200);
      await page.waitForURL(/\/dashboard\/?$/);
      assert.equal(await page.evaluate(() => Boolean(localStorage.getItem('mare_alerta_token'))), true);
      await capture(page, 'ui-02-painel-apos-login');
      return 'POST 200, sessão ativa e painel aberto';
    });

    await check('UI-03', async () => {
      const listResponse = waitResponse(page, '/checklists');
      await visit('/checklist');
      const response = await listResponse;
      assert.equal(response.status(), 200);
      const itens = await response.json();
      const item = itens.find((entry) => entry.status === 'PENDENTE');
      assert.ok(item, 'A conta recém-criada precisa ter uma tarefa pendente');
      const done = itens.filter((entry) => entry.status === 'CONCLUIDO').length;
      const toggle = page.getByRole('button', { name: new RegExp(item.titulo.split(' ')[0], 'i') })
        .filter({ hasText: item.titulo }).first();
      for (const [status, count, file] of [
        ['CONCLUIDO', done + 1, 'ui-03-concluido'], ['PENDENTE', done, 'ui-03-desfeito'],
      ]) {
        const patch = waitResponse(page, `/checklists/${item.id}/toggle`, 'PATCH');
        await toggle.click();
        const changed = await patch;
        assert.equal(changed.status(), 200);
        assert.equal((await changed.json()).status, status);
        await page.getByText(`${count}/${itens.length}`, { exact: true }).first().waitFor();
        await capture(page, file);
      }
      return `GET 200, PATCH 200/200, progresso ${done}/${itens.length} → ${done + 1}/${itens.length} → ${done}/${itens.length}`;
    });

    await check('UI-04', async () => {
      await visit('/ocorrencias');
      const submit = page.getByRole('button', { name: 'Emitir protocolo' });
      const title = page.getByPlaceholder('Ex.: Alagamento na entrada principal');
      let attempts = 0;
      const countAttempts = (request) => {
        if (request.url() === api + '/ocorrencias' && request.method() === 'POST') attempts += 1;
      };
      page.on('request', countAttempts);
      await submit.click();
      assert.equal(await title.evaluate((input) => input.validity.valueMissing), true);
      assert.equal(attempts, 0);
      await capture(page, 'ui-04-titulo-obrigatorio');
      await title.fill(titulo);
      await page.locator('#occ-end-time').click();
      await page.getByRole('button', { name: '14 h', exact: true }).click();
      await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
      await submit.click();
      await page.getByText(/término deve ser igual ou posterior/i).waitFor();
      assert.equal(attempts, 0);
      page.off('request', countAttempts);
      await capture(page, 'ui-04-horario-invalido');

      await visit('/ocorrencias');
      await title.fill(titulo);
      const post = waitResponse(page, '/ocorrencias', 'POST');
      await submit.click();
      const created = await post;
      assert.equal(created.status(), 201);
      const { protocolo } = await created.json();
      await page.getByText(`Protocolo ${protocolo}`, { exact: true }).waitFor();
      await capture(page, 'ui-04-protocolo-emitido');
      const list = waitResponse(page, '/ocorrencias');
      await page.getByRole('link', { name: 'Ver protocolos', exact: true }).click();
      const listed = await list;
      assert.equal(listed.status(), 200);
      assert.ok((await listed.json()).some((entry) => entry.protocolo === protocolo));
      await page.getByRole('heading', { name: titulo, exact: true }).waitFor();
      await capture(page, 'ui-04-protocolo-listado');
      await page.getByPlaceholder('Buscar protocolo...').fill(protocolo);
      const search = waitResponse(page, `/ocorrencias/protocolo/${protocolo}`);
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      const found = await search;
      assert.equal(found.status(), 200);
      assert.equal((await found.json()).protocolo, protocolo);
      await page.getByRole('heading', { name: titulo, exact: true }).waitFor();
      await capture(page, 'ui-04-protocolo-consultado');
      return `título ausente e fim anterior ao início recusados sem POST; POST 201, lista e busca 200 para ${protocolo}`;
    });

    await check('UI-05/telemetria', async () => {
      const series = waitResponse(page, '/telemetria/grafico');
      await visit('/telemetria');
      const data = await series;
      assert.equal(data.status(), 200);
      const points = await data.json();
      assert.ok(points.length > 0, 'A série não retornou pontos');
      const sample = points[0];
      const nivel = sample.level.toLocaleString('pt-BR', {
        minimumFractionDigits: 2, maximumFractionDigits: 2,
      }) + ' m';
      const chuva = sample.rain.toLocaleString('pt-BR', {
        minimumFractionDigits: 1, maximumFractionDigits: 1,
      }) + ' mm/h';
      await page.getByRole('button', { name: 'Tabela', exact: true }).click();
      const row = page.getByRole('row', { name: new RegExp(sample.time) }).first();
      await row.getByRole('cell', { name: nivel, exact: true }).waitFor();
      await row.getByRole('cell', { name: chuva, exact: true }).waitFor();
      await capture(page, 'ui-05-telemetria');
      return `GET 200, ${points.length} pontos, amostra ${sample.time} · ${nivel} · ${chuva}`;
    });

    await check('UI-05/risco', async () => {
      const risk = waitResponse(page, '/painel/resumo');
      await visit('/dashboard');
      const response = await risk;
      assert.equal(response.status(), 200);
      const { risco, estabelecimento, telemetriaDashboard } = await response.json();
      assert.ok(risco?.nivelRisco, 'O resumo deve indicar o nível de risco');
      assert.equal(estabelecimento.bairro, 'CAMPINA');
      assert.match(risco.bairro, /campina/i);
      await page.getByText('Campina', { exact: false }).first().waitFor();
      let headline = 'Operação segura neste turno';
      if (risco.vaiAlagar || risco.nivelRisco === 'CRITICO' || risco.riscoAlagamentoSimples === 'PROVAVEL') {
        headline = 'Risco provável de alagamento';
      } else if (['ALTO', 'MEDIO'].includes(risco.nivelRisco) || risco.riscoAlagamentoSimples === 'ATENCAO') {
        headline = risco.chuvaComMareAlta ? 'Atenção para chuva com maré alta' : 'Acompanhe a subida da maré';
      }
      await page.getByRole('heading', { name: headline, exact: true }).waitFor();
      const peak = risco.nivelMarePrevistoMetros ?? telemetriaDashboard.preamarNivelPrevisto
        ?? telemetriaDashboard.nivelAtual;
      const formattedPeak = peak.toLocaleString('pt-BR', {
        minimumFractionDigits: 2, maximumFractionDigits: 2,
      }) + ' m';
      await page.getByText(formattedPeak, { exact: true }).first().waitFor();
      await capture(page, 'ui-05-dashboard');
      return `GET 200, ${risco.bairro}, ${risco.nivelRisco}, ${headline}, maré ${formattedPeak}`;
    });

    await check('UI-06', async () => {
      await visit('/admin/whatsapp');
      await page.getByText(/acesso restrito ao perfil administrador/i).waitFor();
      const statuses = await page.evaluate(async (apiUrl) => {
        const token = localStorage.getItem('mare_alerta_token');
        const headers = { Authorization: `Bearer ${token}` };
        const [authenticated, restricted] = await Promise.all([
          fetch(apiUrl + '/checklists', { headers }),
          fetch(apiUrl + '/admin/whatsapp/status', { headers }),
        ]);
        return { authenticated: authenticated.status, restricted: restricted.status };
      }, api);
      console.log(`UI-06 HTTP: sessão comum ${statuses.authenticated}, rota admin ${statuses.restricted}`);
      assert.equal(statuses.authenticated, 200);
      assert.ok([401, 403].includes(statuses.restricted), 'A rota admin deve negar acesso');
      await capture(page, 'ui-06-perfil-comum');
      await page.evaluate(() => localStorage.clear());
      await visit('/dashboard');
      await page.waitForURL(/\/entrar\/?$/);
      await capture(page, 'ui-06-anonimo');
      return `perfil comum recebeu ${statuses.restricted} na API admin; anônimo foi redirecionado para /entrar`;
    });

    await check('UI-REDE', async () => {
      await page.evaluate(() => localStorage.clear());
      await page.route(api + '/auth/login', (route) => route.abort('failed'));
      await visit('/entrar');
      await credentials(page, email, senha);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByRole('alert').waitFor();
      assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), '/entrar');
      assert.equal(await page.evaluate(() => localStorage.getItem('mare_alerta_token') === null), true);
      await capture(page, 'ui-rede-login');
      return 'falha simulada no transporte, aviso visível e sessão ausente';
    });
  } finally {
    await browser.close();
  }
}

main().then(() => { process.exitCode = failures ? 1 : 0; }).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
