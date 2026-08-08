import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // Initialize Gemini API lazily
  let aiClient: GoogleGenAI | null = null;
  function getGeminiClient(): GoogleGenAI {
    if (!aiClient) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        throw new Error("A chave GEMINI_API_KEY não foi configurada nos Segredos do AI Studio.");
      }
      aiClient = new GoogleGenAI({ apiKey });
    }
    return aiClient;
  }

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", message: "Servidor SmartFácil rodando com sucesso!" });
  });

  // Serve AdSense ads.txt dynamically or statically
  app.get("/ads.txt", (_req, res) => {
    res.type("text/plain");
    res.send("google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n");
  });

  // Serve robots.txt for Google crawlers
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain");
    res.send("User-agent: *\nAllow: /\n\nSitemap: https://smartfacil.com.br/sitemap.xml\n");
  });

  // Serve basic sitemap.xml for SEO indexing
  app.get("/sitemap.xml", (_req, res) => {
    res.type("text/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://smartfacil.com.br/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
  });

  // Newsletter Subscription
  const subscribers: Array<{ email: string; name?: string; date: string }> = [
    { email: "maria.silva@exemplo.com", name: "Dona Maria", date: "2026-08-01" },
    { email: "jose.oliveira@exemplo.com", name: "Seu José", date: "2026-08-03" },
    { email: "ana.pereira@exemplo.com", name: "Dona Ana", date: "2026-08-05" }
  ];

  app.get("/api/newsletter/subscribers", (_req, res) => {
    res.json({ count: subscribers.length, subscribers });
  });

  app.post("/api/newsletter/subscribe", (req, res) => {
    const { email, name } = req.body;
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "E-mail inválido. Por favor digite um e-mail correto." });
    }
    const existing = subscribers.find((s) => s.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return res.json({ success: true, message: "Você já está cadastrado no nosso Boletim SmartFácil!", alreadySubscribed: true });
    }
    const newSub = { email, name: name || "Leitor Especial", date: new Date().toISOString().split("T")[0] };
    subscribers.push(newSub);
    res.json({ success: true, message: "Inscrição realizada com sucesso! Você receberá dicas no seu e-mail.", subscriber: newSub });
  });

  // Gemini API - Ask Smartphone Question for Seniors
  app.post("/api/gemini/ask", async (req, res) => {
    try {
      const { question } = req.body;
      if (!question || typeof question !== "string") {
        return res.status(400).json({ error: "Pergunta inválida." });
      }

      const ai = getGeminiClient();
      const prompt = `Você é o "Professor Vini", um assistente paciente, gentil e extremamente claro especializado em ensinar idosos e pessoas com dificuldades a usar smartphones (Android e iPhone).
      
A pergunta do usuário é: "${question}".

Siga estas regras estritas na resposta:
1. Responda em Português do Brasil com frases curtas, palavras simples, sem termos técnicos confusos.
2. Use passos numerados (Passo 1, Passo 2, Passo 3) com emojis claros.
3. Se citar botões, explique como eles se parecem (ex: "o ícone da engrenagem amarela", "a bolinha verde do WhatsApp").
4. Mantenha um tom acolhedor e encorajador (ex: "Não se preocupe, você consegue!").
5. Máximo de 300 palavras.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
      });

      res.json({ answer: response.text || "Desculpe, não consegui entender no momento. Tente reformular a pergunta." });
    } catch (err: any) {
      console.error("Erro no Gemini Ask:", err);
      res.status(500).json({
        error: err.message || "Erro ao consultar a inteligência artificial. Verifique se a GEMINI_API_KEY está configurada.",
      });
    }
  });

  // Gemini API - Generate New Article for Blog Creator
  app.post("/api/gemini/generate-article", async (req, res) => {
    try {
      const { topic, targetAudience } = req.body;
      if (!topic) {
        return res.status(400).json({ error: "Tópico do artigo é obrigatório." });
      }

      const ai = getGeminiClient();
      const prompt = `Você é um redator especialista em tecnologia acessível para a terceira idade e iniciantes em smartphones.
Crie um artigo completo em Português do Brasil sobre o tema: "${topic}".
Público-alvo: ${targetAudience || "Idosos e pessoas com pouca afinidade com celulares"}.

Gere a resposta no formato JSON estrito com a seguinte estrutura:
{
  "title": "Título claro e chamativo com tom amigável",
  "category": "Android" | "iPhone" | "WhatsApp" | "Segurança" | "Geral",
  "summary": "Resumo de 2 frases curtas explicando o que a pessoa vai aprender",
  "readTimeMinutes": 5,
  "sections": [
    {
      "heading": "Nome da Seção 1",
      "content": "Texto explicativo detalhado e fácil de entender.",
      "visualDescription": "Descrição de uma ilustração/diagrama simples de 50 palavras explicando visualmente este passo."
    }
  ],
  "tips": ["Dica 1 para não esquecer", "Dica 2 de segurança"],
  "commonDoubts": [
    {"question": "Dúvida comum do idoso?", "answer": "Resposta simples e direta"}
  ]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const parsedData = JSON.parse(text);
      res.json({ article: parsedData });
    } catch (err: any) {
      console.error("Erro ao gerar artigo com Gemini:", err);
      res.status(500).json({
        error: err.message || "Falha ao gerar artigo com a IA.",
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SmartFácil] Servidor rodando na porta ${PORT}`);
  });
}

startServer();
