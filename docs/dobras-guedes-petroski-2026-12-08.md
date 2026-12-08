# Protocolos de dobras cutâneas: Petroski e Guedes e Guedes

Parte 1 da SPEC "Protocolos de dobras cutâneas e notificações do Treino". Busca feita em 08/12/2026.

## Situação no sistema

| Opção do seletor | Situação |
|---|---|
| Petroski — homens (4 dobras) | **Disponível.** A equação já estava no sistema; os coeficientes foram conferidos em tabela publicada. O rótulo passou a mostrar a quantidade de dobras. |
| Petroski — mulheres (4 dobras, com peso e estatura) | **Disponível, sem mudança no cálculo.** |
| Guedes e Guedes — homens (3 dobras) | **Indisponível.** Aparece desabilitada, "aguardando conferência da fonte primária". |
| Guedes e Guedes — mulheres (3 dobras) | **Indisponível**, pelo mesmo motivo. |

O seletor mostra só a variante do sexo do paciente, como antes.

## Conferência por variante

| Variante | Referência | Onde foi conferida | Amostra | Entradas | Equação e conversão | Limitações |
|---|---|---|---|---|---|---|
| Petroski — homens | Petroski EL. *Desenvolvimento e validação de equações generalizadas para a estimativa da densidade corporal em adultos*. Tese, UFSM, 1995. | Tabela 10 de Lopes e Pires Neto (1997), reproduzida em Rêgo RCA, Baptista MT, Salem M. *Equações nacionais para a estimativa da gordura corporal de militares do Exército Brasileiro*. Rev Educ Fís 2008;140:38. A tese não foi conferida diretamente. | Homens adultos do sul do Brasil. A tabela citada dá 18–66 anos; o cadastro do sistema usava 18–61 (mantido). | Subescapular, tríceps, supra-ilíaca, panturrilha medial (mm); idade em anos. | D = 1,10726863 − 0,00081201·S + 0,00000212·S² − 0,00041761·I; %G por Siri (1961). | Em militares jovens, a densidade foi subestimada (Lopes e Pires Neto, 1997: 1,0720 contra 1,0764 na pesagem hidrostática, p < 0,01). Não validada para atletas de futebol. |
| Guedes — homens | Guedes DP. *Estudo da gordura corporal através da mensuração dos valores de densidade corporal e da espessura de dobras cutâneas em universitários*. Dissertação, UFSM, 1985; também Kinesis 1985;2:183-212. | Coeficientes na mesma Tabela 10 (Rev Educ Fís 2008;140:38). A dissertação e o artigo da Kinesis não estão acessíveis online e **não foram conferidos**. | Universitários de Santa Maria (RS). A tabela dá 18–28 anos; outras fontes citam 17–27 ou 18–30 anos e 110 homens. | Tríceps, supra-ilíaca, abdominal (mm); sem idade. | D = 1,17136 − 0,06706·log10(S); %G por Siri. | Exemplo de curso (sem revisão por pares): 8,49 + 7,58 + 17,47 mm resulta em D = 1,06905574. Em militares jovens, sem diferença significativa da pesagem hidrostática (1,0740 contra 1,0764, p = 0,135). |
| Guedes — mulheres | Mesma dissertação e mesmo artigo. | Coeficientes **só em materiais não revisados** (blog de antropometria e calculadora online: 1,16650 e 0,07063). Um artigo revisado traz a versão arredondada (1,1665 − 0,0706·log10) **sem informar as dobras**. | Universitárias de Santa Maria (RS); cerca de 96 mulheres, segundo fontes secundárias. | Coxa, supra-ilíaca, subescapular (mm), segundo fontes secundárias. | D = 1,16650 − 0,07063·log10(S); %G por Siri. | Sem validação externa encontrada. |

## Pontos para o nutricionista decidir

1. **Fonte primária de Guedes.** A SPEC pede manter indisponível a variante sem fonte conferida. Para liberar, é preciso uma cópia da dissertação (UFSM, 1985) ou do artigo da Kinesis (1985;2:183-212) com a tabela das equações.
2. **Coeficientes.** Há versões com 5 casas (1,17136 / 0,06706; 1,16650 / 0,07063) e arredondadas (1,1714 / 0,0671; 1,1665 / 0,0706). O sistema guarda a versão com 5 casas, à espera da confirmação.
3. **Nomenclatura.** As fontes falam em "Guedes (1985)" e, às vezes, "Guedes (1994)", quando citam o livro *Composição corporal: princípios, técnicas e aplicações*. "Guedes e Guedes" é como o manual dos dois autores costuma ser citado. A SPEC usa "Guedes e Guedes"; mantive esse nome no seletor.
4. **Faixa etária de Petroski — homens.** Uma tabela publicada dá 18–66 anos e o sistema usa 18–61. O aviso "fora da população" usa 18–61 até a confirmação.

## Como liberar Guedes

Em `lib/nutricao/avaliacao.ts`, retirar o campo `indisponivel` da variante conferida. O cálculo (`calcularDobras`, caso `guedes`) e as dobras de cada sexo (`dobrasDoProtocolo`) já estão prontos. Atualizar a referência e acrescentar o exemplo publicado em `tests/avaliacao.test.mjs`.

## Comportamento (para todas as variantes)

- Só as dobras da variante escolhida são exigidas; as medidas de cada ponto ficam guardadas ao trocar de protocolo.
- Campo vazio, dobra não positiva ou idade ausente deixam o percentual em branco e indicam o que falta.
- O protocolo fica salvo com identificador estável (`petroski`, `guedes`), e a avaliação reaberta mantém as medidas e o resultado.
- O avatar continua recebendo só as dobras aferidas.

## Fontes consultadas

- Rêgo RCA, Baptista MT, Salem M. Rev Educ Fís 2008;140 (Tabela 10, de Lopes e Pires Neto, 1997): https://jpe.emnuvens.com.br/revista/article/download/326/355/1200
- Conterato EV, Vieira EL. Disciplinarum Scientia, Ciên Biol Saúde 2001;2(1):125-137 (referência completa da dissertação de Guedes): https://periodicos.ufn.edu.br/index.php/disciplinarumS/article/download/801/745/2483
- Material secundário, não revisado (só para comparação): http://equipedaantropometria.blogspot.com/2009/11/valores-normativos-e-protocolos.html ; https://www.ufrgs.br/locomotion/Agenda/apresentacoes/Antropometria%20II.pdf
