export function errorHandler(err, req, res, _next) {
  console.error('Erro não tratado:', err)
  return res.status(500).json({ error: 'Erro interno do servidor' })
}
