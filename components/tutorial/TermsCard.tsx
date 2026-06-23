import React from 'react';
import { View, Text, StyleSheet, Dimensions, ScrollView } from 'react-native';

const { width, height } = Dimensions.get('window');

export default function TermsCard({ title = 'Términos de Uso' }: { title?: string }) {
    return (
        <View style={styles.cardContainer}>
            <View style={styles.card}>
                <Text style={styles.title}>{title}</Text>

                <ScrollView
                    style={styles.scrollArea}
                    showsVerticalScrollIndicator={true}
                    contentContainerStyle={{ paddingBottom: 20 }}
                >
                    <Text style={styles.text}>
                        1. <Text style={styles.bold}>Uso Aceptable:</Text> Las herramientas de Inteligencia Artificial (IA) proporcionadas están pensadas únicamente para la creación de contenido lícito y ético. Queda estrictamente prohibido su uso para generar material que viole derechos de autor, normativas locales o internacionales, o que suplante la identidad de personas reales sin su consentimiento expreso.
                        {'\n\n'}
                        2. <Text style={styles.bold}>Generación de Figuras Públicas:</Text> Está terminantemente prohibido usar los modelos de IA de esta aplicación para simular el rostro, la voz o el comportamiento de figuras públicas, políticos, o celebridades, con el fin de generar desinformación, discurso de odio, o daño a la reputación ('deepfakes').
                        {'\n\n'}
                        3. <Text style={styles.bold}>Aviso de Responsabilidad:</Text> El usuario asume toda la responsabilidad legal del contenido que genere, edite o comparta utilizando estas herramientas. Los desarrolladores de la aplicación se reservan el derecho de suspender o cancelar cuentas que violen estas normas.
                        {'\n\n'}
                        4. <Text style={styles.bold}>Propiedad del Contenido:</Text> Siguiendo los términos de las APIs subyacentes, tú mantienes los derechos de uso sobre el contenido que generas siempre y cuando no infrinja derechos de terceros.
                        {'\n\n'}
                        Al utilizar esta herramienta, confirmas que has leído, entendido y aceptado estas condiciones.
                    </Text>
                </ScrollView>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    cardContainer: {
        width: width,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    card: {
        width: '100%',
        backgroundColor: '#1E1E1E',
        borderRadius: 40,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#2A2A2A',
        height: height * 0.65,
    },
    title: {
        fontSize: 22,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 20,
        textAlign: 'center',
    },
    scrollArea: {
        flex: 1,
        width: '100%',
    },
    text: {
        color: '#A0A0A0',
        fontSize: 14,
        lineHeight: 22,
        textAlign: 'justify',
    },
    bold: {
        fontWeight: '700',
        color: '#E0E0E0',
    }
});
