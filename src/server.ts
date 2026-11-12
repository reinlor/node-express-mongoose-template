import "dotenv/config";
import app from "./app.js"

const PORT = process.env.PORT || 5000

const server = app.listen(PORT, () => {
    try {
        console.log(`Server Listening running on http://localhost:${PORT}/`)
    } catch (err: unknown) {
        if (err instanceof Error){
            console.log(err.name)
        }
    }
})