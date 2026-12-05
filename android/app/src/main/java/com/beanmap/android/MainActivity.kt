package com.beanmap.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.beanmap.android.ui.BeanmapApp
import com.beanmap.android.ui.theme.BeanmapTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            BeanmapTheme {
                BeanmapApp()
            }
        }
    }
}
