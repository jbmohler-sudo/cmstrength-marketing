const PROJECTS = [
  {
    name: 'cms',
    urlEnv: 'CMS_SUPABASE_URL',
    keyEnv: 'CMS_SUPABASE_ANON_KEY',
  },
  {
    name: 'wizemeals',
    urlEnv: 'WIZEMEALS_SUPABASE_URL',
    keyEnv: 'WIZEMEALS_SUPABASE_ANON_KEY',
  },
];

function missingEnvNames(urlEnv, keyEnv) {
  const missing = [];
  if (!process.env[urlEnv]) missing.push(urlEnv);
  if (!process.env[keyEnv]) missing.push(keyEnv);
  return missing;
}

async function pingProject(project) {
  const missing = missingEnvNames(project.urlEnv, project.keyEnv);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing environment variable(s): ${missing.join(', ')}`,
    };
  }

  const baseUrl = String(process.env[project.urlEnv]).replace(/\/+$/, '');
  const key = process.env[project.keyEnv];

  try {
    const response = await fetch(
      `${baseUrl}/rest/v1/keep_alive?select=*&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Request failed with status ${response.status}`,
      };
    }

    return { ok: true, status: response.status };
  } catch {
    return { ok: false, error: 'Request failed' };
  }
}

function publicResult(result) {
  if (result.ok) {
    return { status: result.status };
  }

  const payload = {};
  if (typeof result.status === 'number') payload.status = result.status;
  if (result.error) payload.error = result.error;
  return payload;
}

module.exports = async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const timestamp = new Date().toISOString();
  const settled = await Promise.all(PROJECTS.map((project) => pingProject(project)));
  const results = {
    cms: publicResult(settled[0]),
    wizemeals: publicResult(settled[1]),
  };
  const ok = settled.every((result) => result.ok);

  res.status(ok ? 200 : 500).json({
    ok,
    results,
    timestamp,
  });
};
