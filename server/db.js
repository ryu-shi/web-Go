const { PrismaClient } = require('@prisma/client');

// PrismaClientのインスタンスを作成
const prisma = new PrismaClient();

module.exports = {
    prisma
};
