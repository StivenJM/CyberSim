export const ANDINAPAY_CARD_EXPORT_NAME = 'exportacion_bd_tarjetas.json'
export const ANDINAPAY_CARD_EXPORT_PATH = `data/${ANDINAPAY_CARD_EXPORT_NAME}`
export const ANDINAPAY_CARD_TABLE_NAME = 'andinapay_tarjetas'
export const ANDINAPAY_LEGACY_SAMPLE_PATH = 'data/partial-v1.json'

export interface AndinaPayReportedCardRow {
	readonly id: string
	readonly customerName: string
	readonly cardNumber: string
	readonly expiry: string
}

// Deliberately invalid card numbers and fictitious names for this exercise.
// Only the card number is sealed; each fixture uses a distinct IV and AAD.
const fixtures = [
	{
		id: '10481',
		customerName: 'Ana Ejemplo',
		cardNumber: '0000 0000 0000 0001',
		expiry: '08/28',
		sealed: {
			ivHex: '50e010688ee80b7c3fbab9ce',
			aadUtf8: 'AndinaPay|card-export|10481|v1',
			ciphertextHex: '04cc48429fd63d1db98b69545bff722d04b672',
			tagHex: '836852f40d8df63a48ff50708484dc4e',
		},
	},
	{
		id: '10482',
		customerName: 'Diego Ejemplo',
		cardNumber: '0000 0000 0000 0002',
		expiry: '11/29',
		sealed: {
			ivHex: '2a6f5737b1a92d375814f62e',
			aadUtf8: 'AndinaPay|card-export|10482|v1',
			ciphertextHex: '263a9d7f05232acf9b85b9692cf4c53b70574d',
			tagHex: 'e6af733711ac0a3f8b50c18bf183c747',
		},
	},
	{
		id: '10483',
		customerName: 'Lucía Ejemplo',
		cardNumber: '0000 0000 0000 0003',
		expiry: '03/27',
		sealed: {
			ivHex: '51a4d9aa95c42d2d5e5ecdb2',
			aadUtf8: 'AndinaPay|card-export|10483|v1',
			ciphertextHex: '0e346a777131829c73c2a14b7fcff945abc78e',
			tagHex: '665cb89daa125db842e1ecb367d264ec',
		},
	},
	{
		id: '10484',
		customerName: 'Mateo Ejemplo',
		cardNumber: '0000 0000 0000 0004',
		expiry: '06/30',
		sealed: {
			ivHex: 'bf5f1302ec52916fc6bbfb05',
			aadUtf8: 'AndinaPay|card-export|10484|v1',
			ciphertextHex: 'cb7bab96141d3731d2e27d4b0f47a5e33fecb8',
			tagHex: '745b59e4f5e6ab009d3f732d62542073',
		},
	},
	{
		id: '10485',
		customerName: 'Carla Ejemplo',
		cardNumber: '0000 0000 0000 0005',
		expiry: '12/28',
		sealed: {
			ivHex: 'cfb4ecc14b8c4f20160dc171',
			aadUtf8: 'AndinaPay|card-export|10485|v1',
			ciphertextHex: '4104762b3c43f89f2f7ab7540d24491be116cc',
			tagHex: 'f081947f62bc42ee4d229b6be5c23e32',
		},
	},
	{
		id: '10486',
		customerName: 'Bruno Ejemplo',
		cardNumber: '0000 0000 0000 0006',
		expiry: '04/29',
		sealed: {
			ivHex: '559db13d76260abc9ee08f56',
			aadUtf8: 'AndinaPay|card-export|10486|v1',
			ciphertextHex: 'cc4cb592eb71ec3f7a09b845ecfa1585360268',
			tagHex: 'ae4883b5cc46c98ab2a5b6e65dbc0d03',
		},
	},
] as const

export const ANDINAPAY_REPORTED_CARD_ROWS: readonly AndinaPayReportedCardRow[] =
	fixtures.map(({ id, customerName, cardNumber, expiry }) => ({
		id,
		customerName,
		cardNumber,
		expiry,
	}))

export const ANDINAPAY_EXPORTED_CARD_ROWS = fixtures.map(
	({ id, customerName, expiry, sealed }) => ({
		id,
		nombre_cliente: customerName,
		fecha_vencimiento: expiry,
		num_tarjeta: { algoritmo: 'AES-256-GCM', ...sealed },
	}),
)
