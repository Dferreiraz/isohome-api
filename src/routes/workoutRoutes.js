import { Router } from 'express'
import {
  getState,
  updateWeek,
  getWorkouts,
  createWorkout,
  deleteWorkout,
} from '../controllers/workoutController.js'

const router = Router()

router.get('/state', getState)
router.patch('/state/week', updateWeek)

router.get('/workouts', getWorkouts)
router.post('/workouts', createWorkout)
router.delete('/workouts/:id', deleteWorkout)

export default router