require("dotenv").config();

const express = require("express");
const { deploy, listProjects } = require("./deploy");

const app = express();
app.use(express.json());

const DEPLOY_TOKEN = process.env.DEPLOY_TOKEN;
const PORT = process.env.PORT || 3000;

function auth(req, res, next) {
  const token = req.query.token || req.headers["x-deploy-token"] || req.body?.token;
  if (!DEPLOY_TOKEN) return next();
  if (token !== DEPLOY_TOKEN) {
    return res.status(401).json({ error: "Unauthorized: invalid or missing deploy token" });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({
    status: "ok",
    service: "mini-vercel",
    version: "1.0.0",
    projects: listProjects(),
    endpoints: {
      "GET /": "health check",
      "GET /projects": "list deployed projects",
      "POST /deploy": "trigger deployment (body: { project, token })",
    },
  });
});

app.get("/projects", (req, res) => {
  res.json({ projects: listProjects() });
});

app.post("/deploy", auth, (req, res) => {
  const { project } = req.body;

  if (!project) {
    return res.status(400).json({ error: "Missing 'project' in request body" });
  }

  const available = listProjects();
  if (!available.includes(project)) {
    return res.status(404).json({
      error: `Project "${project}" not found`,
      available,
      hint: `Clone your repo into projects/${project}/ first`,
    });
  }

  console.log(`[deploy] Starting deployment for: ${project}`);
  const result = deploy(project);

  if (result.success) {
    res.json({ success: true, message: `${project} deployed successfully`, results: result.results, logFile: result.logFile });
  } else {
    res.status(500).json({ success: false, error: `Deployment failed at: ${result.step}`, results: result.results, logFile: result.logFile });
  }
});

app.listen(PORT, () => {
  console.log(`[mini-vercel] Server running on http://localhost:${PORT}`);
  console.log(`[mini-vercel] Deploy token ${DEPLOY_TOKEN ? "enabled" : "DISABLED (set DEPLOY_TOKEN in .env)"}`);
  console.log(`[mini-vercel] Projects directory: ${require("path").join(__dirname, "projects")}`);
});