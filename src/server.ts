import "dotenv/config";
import app from "./app.js"
import { normalizePort } from "./utils"

const PORT = normalizePort(process.env.PORT)

const server = app.listen(PORT, () => {
    try {
        console.log(`Server Listening running on http://localhost:${PORT}/`)
    } catch (err: unknown) {
        if (err instanceof Error){
            console.log(err.name)
        }
    }
})