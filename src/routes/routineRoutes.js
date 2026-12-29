import { Router } from 'express'
import { optionalAuth } from '../middlewares/auth.js'
import {
  createRoutine,
  deleteRoutine,
  getRoutineById,
  getRoutines,
  replaceRoutineExercises,
  updateRoutine,
} from '../controllers/routineController.js'

const router = Router()

router.use(optionalAuth)

router.get('/routines', getRoutines)
router.post('/routines', createRoutine)
router.get('/routines/:routineId', getRoutineById)
router.patch('/routines/:routineId', updateRoutine)
router.delete('/routines/:routineId', deleteRoutine)
router.put('/routines/:routineId/exercises', replaceRoutineExercises)

export default router
