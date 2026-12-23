import { Router } from 'express'
import {
  getState,
  updateWeek,
  getWorkouts,
  getWorkoutById,
  createWorkout,
  deleteWorkout,
  resetWorkouts,
  getLastExerciseLog,
} from '../controllers/workoutController.js'

const router = Router()

router.get('/state', getState)
router.patch('/state/week', updateWeek)

router.get('/workouts', getWorkouts)
router.get('/workouts/:id', getWorkoutById)
router.post('/workouts', createWorkout)
router.delete('/workouts/:id', deleteWorkout)

router.get('/exercises/:exerciseId/last', getLastExerciseLog)

router.post('/reset', resetWorkouts)

export default router
