import { getTestRunRepository } from "@/lib/db"

const failure = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status })

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  try {
    const run = await getTestRunRepository().findById(id)
    return run
      ? Response.json(run)
      : failure(404, "NOT_FOUND", "Teste não encontrado.")
  } catch (error) {
    console.error(`[api/tests] could not read run ${id}:`, error)
    return failure(500, "INTERNAL_ERROR", "Não foi possível ler o teste.")
  }
}
