import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";

// SEM mocks: o formulário é enviado por HTTP ao app real e o usuário é
// gravado no SQLite em memória (config/database.js troca para SQLite em
// NODE_ENV=test). Pega divergências entre o <select> de registro.handlebars,
// a whitelist do AuthController e o ENUM do model User, que os testes
// unitários com User mockado não enxergam.
import app from "../../app.js";
import sequelize from "../../config/database.js";
import User from "../../models/User.js";
import { BASE_PATH } from "../../config/basePath.js";

const SENHA_VALIDA = "Senha@123";

// Envia como multipart, igual ao formulário (que tem upload de foto)
function registrar(campos) {
  const req = request(app).post(`${BASE_PATH}/registro`);
  for (const [chave, valor] of Object.entries(campos)) {
    if (valor !== undefined) req.field(chave, valor);
  }
  return req;
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

describe("POST /registro (HTTP e persistência real)", () => {
  it.each(["ESTUDANTE", "PESQUISADOR"])(
    "cadastra um %s e redireciona para o login",
    async (tipoUsuario) => {
      const email = `${tipoUsuario.toLowerCase()}@acad.ifma.edu.br`;

      const res = await registrar({ nome: "Ana", email, senha: SENHA_VALIDA, tipoUsuario });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`${BASE_PATH}/login`);

      const salvo = await User.findOne({ where: { email } });
      expect(salvo).not.toBeNull();
      expect(salvo.tipoUsuario).toBe(tipoUsuario);
      expect(salvo.senha).not.toBe(SENHA_VALIDA); // gravada como hash
    }
  );

  it.each(["ADMIN", "pesquisador", undefined])(
    "recusa o tipo %s sem gravar nada",
    async (tipoUsuario) => {
      const res = await registrar({
        nome: "Ana",
        email: "invasor@acad.ifma.edu.br",
        senha: SENHA_VALIDA,
        tipoUsuario,
      });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(`${BASE_PATH}/registro`);
      expect(await User.count()).toBe(0);
    }
  );
});
