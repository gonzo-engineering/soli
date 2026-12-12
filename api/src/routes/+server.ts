export async function GET() {
	const apiVersion = '1.0.0';
	return Response.json({ version: apiVersion });
}
