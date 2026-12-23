import { Router } from 'express'
import {
  getExercises,
  getExerciseById,
  createExercise,
  updateExercise,
  deleteExercise,
  replaceExerciseAlternatives,
} from '../controllers/exerciseController.js'

const router = Router()

// Mantém GET /exercises/:exerciseId/last em workoutRoutes (montado antes),
// para que a rota específica tenha prioridade sobre /exercises/:exerciseId.
router.get('/exercises', getExercises)
router.post('/exercises', createExercise)
router.get('/exercises/:exerciseId', getExerciseById)
router.patch('/exercises/:exerciseId', updateExercise)
router.delete('/exercises/:exerciseId', deleteExercise)
router.put('/exercises/:exerciseId/alternatives', replaceExerciseAlternatives)

export default router
