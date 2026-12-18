import { Router } from 'express'
import {
  getState,
  updateWeek,
  getWorkouts,
  createWorkout,
  deleteWorkout,
  resetWorkouts,
} from '../controllers/workoutController.js'

const router = Router()

router.get('/state', getState)
router.patch('/state/week', updateWeek)

router.get('/workouts', getWorkouts)
router.post('/workouts', createWorkout)
router.delete('/workouts/:id', deleteWorkout)

router.post('/reset', resetWorkouts)

export default router