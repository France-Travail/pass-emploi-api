import { Logger } from '@nestjs/common'

// Les handlers loguent via le Logger Nest : silence pendant les tests.
Logger.overrideLogger(false)
